// Makes the skill visible to every agent on the machine and keeps the companion skills (mattpocock/skills) current.
// Companions are installed one way only, with `npx skills` (decision 2026-12-14): a plugin copy of the same
// collection is reported as a duplicate and removed only by the user.
//   node <skill>/scripts/install.mjs --check          # report; exit 1 when something is missing
//   node <skill>/scripts/install.mjs                  # plan: what it would create and run
//   node <skill>/scripts/install.mjs --apply          # do it (after the user approved the plan)
//   node <skill>/scripts/install.mjs --companions [--apply]   # companions only, then list new skills in the collection
//   node <skill>/scripts/install.mjs --project [--dir <root>] [--apply]   # one project only (default root: cwd)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AGENTS } from './lib/agent.mjs';
import { parseArgs } from './lib/args.mjs';
import { checkCompanions, companionNames } from './lib/companions.mjs';
import { backticked } from './lib/markdown.mjs';
import { isMain, SKILL_ROOT } from './lib/main.mjs';

export const SKILL_NAME = 'delivering-tickets';
export const COLLECTION = 'mattpocock/skills';
const NPX_AGENT_IDS = { claude: 'claude-code', codex: 'codex', copilot: 'github-copilot' };
const NPX_SKILL_DIR = { claude: '.claude/skills', codex: '.agents/skills', copilot: '.agents/skills' };

const realpath = file => {
  try {
    return realpathSync(file);
  } catch {
    return null;
  }
};
const readJson = file => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const inside = (child, parent) => {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

export function onPath(name) {
  const finder = process.platform === 'win32' ? 'where' : 'which';
  return spawnSync(finder, [name], { encoding: 'utf8' }).status === 0;
}

// Where each agent must find the skill, and whether it does: ok, missing (a link can be made) or conflict.
export function skillVisibility({ home, skillRoot = SKILL_ROOT }) {
  const real = realpath(skillRoot) ?? skillRoot;
  const shared = path.join(home, '.agents', 'skills');
  const sharedLink = path.join(shared, SKILL_NAME);
  const sharedOk = inside(real, realpath(shared) ?? shared) || realpath(sharedLink) === real;
  const claudeLink = path.join(home, '.claude', 'skills', SKILL_NAME);
  const status = (ok, link) => {
    if (ok) return 'ok';
    return existsSync(link) ? 'conflict' : 'missing';
  };
  const sharedStatus = status(sharedOk, sharedLink);
  return [
    { agent: 'claude', link: claudeLink, target: real, status: status(realpath(claudeLink) === real, claudeLink) },
    { agent: 'codex', link: sharedLink, target: real, status: sharedStatus },
    { agent: 'copilot', link: sharedLink, target: real, status: sharedStatus },
  ];
}

// Collection skills installed with `npx skills` (its lock file), and plugin copies of the same collection.
export function collectionInstalls(home) {
  const lock = readJson(path.join(home, '.agents', '.skill-lock.json'));
  const npx = Object.entries(lock?.skills ?? {}).filter(([, entry]) => entry.source === COLLECTION).map(([name]) => name);
  const claudePlugins = Object.keys(readJson(path.join(home, '.claude', 'plugins', 'installed_plugins.json'))?.plugins ?? {});
  const plugins = {
    claude: claudePlugins.find(id => id.startsWith('mattpocock-skills@')) ?? null,
    codex: ['.codex/plugins/cache/mattpocock', '.codex/plugins/mattpocock'].map(dir => path.join(home, dir)).find(existsSync) ?? null,
    copilot: ['.copilot/installed-plugins/mattpocock', '.copilot/plugins/mattpocock'].map(dir => path.join(home, dir)).find(existsSync) ?? null,
  };
  return { npx, plugins };
}

// Project scope: companions already found at user or project level are enough; the rest go into the project.
export function projectCompanionPlan({ agents, home, cwd, skillRoot = SKILL_ROOT }) {
  const lacking = agents.filter(agent =>
    checkCompanions({ agent, skillRoot, home, cwd }).lines.some(line => /^COMPANION (MISSING|UNVERIFIED)/.test(line)),
  );
  const flags = lacking.map(agent => `-a ${NPX_AGENT_IDS[agent]}`).join(' ');
  return { commands: lacking.length ? [`npx -y skills add ${COLLECTION} ${flags} -y`] : [], lines: [] };
}

export function companionPlan({ agents, home }) {
  const { npx, plugins } = collectionInstalls(home);
  const visible = agent => npx.some(name => existsSync(path.join(home, NPX_SKILL_DIR[agent], name)));
  const commands = [];
  const lines = [];
  const missing = agents.filter(agent => !visible(agent));
  if (npx.length) commands.push('npx -y skills update');
  if (missing.length) commands.push(`npx -y skills add ${COLLECTION} -g ${missing.map(agent => `-a ${NPX_AGENT_IDS[agent]}`).join(' ')} -y`);
  for (const agent of agents) {
    if (plugins[agent] && visible(agent)) {
      lines.push(`DUPLICATE ${agent}: the ${COLLECTION} plugin (${plugins[agent]}) and the npx skills copies both load the collection; keep npx skills, remove the plugin (the user runs it)`);
    }
  }
  return { commands, lines };
}

// Collection skills neither mapped to a phase nor already reviewed (reference/companion-skills.md).
export function newCollectionSkills({ installed, skillRoot = SKILL_ROOT }) {
  const text = readFileSync(path.join(skillRoot, 'reference', 'companion-skills.md'), 'utf8');
  const reviewed = backticked(/## Reviewed, not used([\s\S]*?)(\n## |$)/.exec(text)?.[1] ?? '');
  const known = new Set([...companionNames(skillRoot), ...reviewed]);
  return installed.filter(name => !known.has(name)).sort();
}

// project: the project root when the skill is installed for one project only; links then go under it.
export function installPlan({ home, agents, skillRoot = SKILL_ROOT, companionsOnly = false, project = null }) {
  const lines = [];
  const links = [];
  const base = project ?? home;
  if (!companionsOnly) {
    const seen = new Set();
    for (const item of skillVisibility({ home: base, skillRoot }).filter(entry => agents.includes(entry.agent))) {
      if (item.status === 'ok') lines.push(`SKILL OK ${item.agent}`);
      else if (item.status === 'conflict') lines.push(`SKILL CONFLICT ${item.agent}: ${item.link} exists and is not this skill; move it aside first`);
      else {
        lines.push(`SKILL MISSING ${item.agent}: link ${item.link} → ${item.target}`);
        if (!seen.has(item.link)) links.push(item);
        seen.add(item.link);
      }
    }
  }
  const companions = project ? projectCompanionPlan({ agents, home, cwd: project, skillRoot }) : companionPlan({ agents, home });
  lines.push(...companions.lines);
  for (const agent of agents) lines.push(...checkCompanions({ agent, skillRoot, home, cwd: base }).lines.map(line => `${line} (${agent})`));
  return { lines, links, commands: companions.commands };
}

export function makeLink({ link, target }) {
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['check', 'apply', 'companions', 'project'] });
  const home = process.env.DT_HOME || os.homedir();
  const project = args.project ? path.resolve(args.dir ?? process.cwd()) : null;
  const agents = AGENTS.filter(onPath);
  console.log(`AGENTS on this machine: ${agents.length ? agents.join(', ') : 'none found on PATH'}`);
  console.log(project ? `SCOPE project ${project}` : 'SCOPE global');
  const plan = installPlan({ home, agents, companionsOnly: args.companions, project });
  for (const line of plan.lines) console.log(line);
  const missing = plan.lines.some(line => /^(SKILL (MISSING|CONFLICT)|COMPANION MISSING)/.test(line));
  if (args.check) process.exit(missing ? 1 : 0);

  for (const link of plan.links) {
    if (args.apply) makeLink(link);
    console.log(`${args.apply ? 'LINKED' : 'WOULD LINK'} ${link.link} → ${link.target}`);
  }
  for (const command of plan.commands) {
    console.log(`${args.apply ? 'RUN' : 'WOULD RUN'} ${command}`);
    if (args.apply && spawnSync(command, { shell: true, stdio: 'inherit' }).status !== 0) {
      console.log(`FAILED ${command}`);
      process.exit(1);
    }
  }
  if (args.companions) {
    const fresh = newCollectionSkills({ installed: collectionInstalls(home).npx });
    console.log(fresh.length ? `NEW IN COLLECTION ${fresh.join(', ')}: propose a phase for each, add only after the user approves` : 'NEW IN COLLECTION none');
  }
  if (project) {
    for (const dir of ['.agents/skills/delivering-tickets', '.claude/skills/delivering-tickets']) {
      if (existsSync(path.join(project, dir)) && spawnSync('git', ['check-ignore', '-q', dir], { cwd: project }).status === 1) {
        console.log(`NOTE ${dir} is not git-ignored: add it to .gitignore, or commit it on purpose`);
      }
    }
  }
  if (!args.apply && (plan.links.length || plan.commands.length)) console.log('PLAN only: rerun with --apply after the user approves. Restart the agent session afterwards if it loads skills at start.');
}
