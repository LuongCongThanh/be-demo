// Every-run start checks for one ticket in one call. Run from the project root:
//   node <skill>/scripts/start-run.mjs --key PROJ-260 [--agent claude|codex|copilot]
// Checks the config and companion skills, records the session, validates the state, the branch, the commits and the
// snapshot fingerprints, then prints the phase and the files to read. Its output stands in for reading state.json.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { stateProblems } from './check-state.mjs';
import { fingerprint } from './check-source-fingerprint.mjs';
import { phaseFile } from './state-machine.mjs';
import { AGENTS, detectAgent, sessionId } from './lib/agent.mjs';
import { parseArgs } from './lib/args.mjs';
import { checkCompanions } from './lib/companions.mjs';
import { capabilityOn, CONFIG_FILE, loadConfig, stateDir } from './lib/config.mjs';
import { currentBranch, git, isAncestor, refExists } from './lib/git.mjs';
import { fail, isMain, SKILL_ROOT } from './lib/main.mjs';
import { configProblems } from './lib/schema.mjs';
import { markSession, readState, writeJsonAtomic } from './lib/state-io.mjs';

const RESUME_PHASES = new Set(['respec', 'blocked', 'g1', 'g2', 'done']);

const grepKey = key => `${key.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}([^A-Za-z0-9-]|$)`;

export function staleCommits(state, cwd) {
  return (state.commits ?? []).map(commit => commit.sha).filter(sha => sha && !isAncestor(sha, 'HEAD', cwd));
}

export function sourceLine(sources = {}) {
  const parts = Object.entries(sources).map(([name, source]) => {
    if (!source || typeof source !== 'object') return `${name} ${source}`;
    const version = source.version ?? source.updated ?? source.sha256?.slice(0, 12) ?? source.fetchedAt;
    return version ? `${name} ${version}` : name;
  });
  return parts.length ? `SOURCES ${parts.join(' · ')}` : null;
}

export function openSliceLines(state, now = Date.now()) {
  return (state.slices ?? []).filter(slice => slice.status === 'code').map(slice => {
    const age = slice.startedAt ? `started ${Math.round((now - Date.parse(slice.startedAt)) / 60000)} min ago` : 'start time unknown';
    return `SLICE OPEN ${slice.id} (${age}): check for a sub-agent still working on it before starting another`;
  });
}

export function startRun({ key, agent: agentArg, cwd = process.cwd(), env = process.env, now = new Date(), home }) {
  const out = [];
  const problems = [];
  const read = file => out.push(`READ ${path.join(SKILL_ROOT, file).split(path.sep).join('/')}`);

  const { exists, config, raw } = loadConfig(cwd);
  if (!exists) {
    out.push(`NO CONFIG ${CONFIG_FILE}: onboard this project first`);
    read('reference/onboarding.md');
    return { code: 0, out };
  }
  const invalid = configProblems(raw);
  if (invalid.length) {
    out.push(...invalid.map(problem => `CONFIG INVALID ${problem}`));
    problems.push('config');
  }

  const agent = agentArg ?? detectAgent(env);
  if (AGENTS.includes(agent)) {
    out.push(`AGENT ${agent}`);
    read(`reference/agents/${agent}.md`);
  } else {
    out.push(`AGENT unknown: pass --agent ${AGENTS.join('|')} or set DT_AGENT`);
  }
  const companions = checkCompanions({ agent, skillRoot: SKILL_ROOT, home: home ?? env.DT_HOME, cwd, extra: config.companions?.roots });
  out.push(...companions.lines);
  if (companions.missing.length) problems.push('companion');

  const { file: stateFile, state: loaded } = readState(config, key, cwd);
  if (!loaded) {
    out.push(`NO STATE for ${key}: phase 1 (story → 1-spec, bug → 1-bug)`);
    read('phases/1-spec.md');
    if (companions.missing.length) read('reference/companion-skills.md');
    return { code: companions.missing.length || invalid.length ? 1 : 0, out };
  }

  let state = loaded;
  const id = sessionId(env);
  const marked = markSession(state, { id, agent }, now.toISOString());
  if (marked !== state) {
    writeJsonAtomic(stateFile, marked);
    state = marked;
  }
  const sessionLine = id ? `SESSION recorded (${(state.sessions ?? []).length} sessions)` : 'WARN no session id from the agent: session not recorded';

  const realApi = capabilityOn(config, 'real-api');
  const stateCheck = stateProblems(state, { realApi });
  problems.push(...stateCheck);

  let branchLine = 'BRANCH not set yet (phase 1 step 0)';
  if (state.branch) {
    const branch = currentBranch(cwd);
    branchLine = branch === state.branch ? `BRANCH OK ${branch}` : `BRANCH RED: on ${branch || '(detached)'}, state.branch is ${state.branch}`;
    if (branch !== state.branch) problems.push(branchLine);
  }

  // why: a squash or rebase after push leaves state.commits on SHAs that HEAD no longer holds, so every later check reads the wrong commits.
  const stale = staleCommits(state, cwd);
  if (stale.length) {
    const onHead = git(['log', '-E', `--grep=${grepKey(key)}`, '--format=%h %s', '-5', 'HEAD'], { cwd, allowFail: true }).out.split('\n').filter(Boolean);
    problems.push(`COMMITS STALE ${stale.join(', ')} not on HEAD (history rewritten); ${key} commits on HEAD: ${onHead.length ? onHead.join(' | ') : 'none'}`);
  }

  // why: a state rebuilt at an early phase after the ticket was already pushed would deliver it twice.
  if (['spec', 'plan', 'g1'].includes(state.phase) && state.branch && refExists(`origin/${state.branch}`, cwd)) {
    const pushed = git(['log', '-E', `--grep=^${grepKey(key)}`, '--format=%h', '-5', `origin/${state.branch}`], { cwd, allowFail: true }).out.split('\n').filter(Boolean);
    if (pushed.length) problems.push(`STATE MISMATCH phase ${state.phase} but ${key} commits are on origin/${state.branch}: ${pushed.join(', ')}`);
  }

  let fingerprintLine;
  if (existsSync(path.join(cwd, stateDir(config, key), 'source-fingerprints.json'))) {
    const result = fingerprint({ config, key, mode: 'check', cwd });
    fingerprintLine = result.lines.at(-1);
    if (!result.ok) problems.push(...result.lines.filter(line => line !== fingerprintLine), fingerprintLine);
  }

  const slice = state.phase === 'code' && state.currentSlice ? ` slice ${state.currentSlice}` : '';
  out.push(`PHASE ${state.phase} (${state.mode ?? 'mode not set'})${slice} | next: ${state.next ?? '-'}`);
  if (state.blocked?.length) out.push(`BLOCKED ${state.blocked.map(item => item.ac).join(', ')}`);
  const openSlices = openSliceLines(state, now.getTime());
  out.push(...openSlices);
  out.push(stateCheck.length ? 'STATE RED' : 'STATE OK', branchLine, sessionLine);
  if (fingerprintLine) out.push(fingerprintLine);
  const sources = sourceLine(state.sources);
  if (sources) out.push(sources);

  if (problems.length || openSlices.length || RESUME_PHASES.has(state.phase)) read('reference/resume.md');
  const file = state.phase === 'done' ? null : phaseFile(state);
  if (file) read(file);
  // why: the gotchas are the project's recorded pitfalls; a sub-agent or a fresh session reaches them only if they are named here.
  if (['code', 'verify', 'review'].includes(state.phase)) {
    const dir = path.join(cwd, config.paths.gotchas);
    const names = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith('.md')).sort() : [];
    out.push(...names.map(name => `READ ${path.posix.join(config.paths.gotchas, name)}`));
  }
  for (const problem of problems) {
    if (problem === 'companion' || problem === 'config' || problem === branchLine || problem === fingerprintLine) continue;
    out.push(stateCheck.includes(problem) ? `FAIL state: ${problem}` : problem);
  }
  return { code: problems.length ? 1 : 0, out };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: start-run.mjs --key <KEY> [--agent claude|codex|copilot]');
  if (args.agent && !AGENTS.includes(args.agent)) fail(`--agent must be one of ${AGENTS.join(' | ')}`);
  const { code, out } = startRun({ key: args.key, agent: args.agent });
  for (const line of out) console.log(line);
  process.exit(code);
}
