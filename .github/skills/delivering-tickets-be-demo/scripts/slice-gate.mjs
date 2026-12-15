// One-call quality check for a slice, the final check, verify or a review round. Runs every configured command and
// enabled capability check, writes raw logs outside the repository and a short summary under the ticket's state, and
// prints a short table. Green is claimed only from its GATE GREEN line. Run from the project root:
//   node <skill>/scripts/slice-gate.mjs --key PROJ-260 --label S1 --files src/a.ts,src/b.ts [--specs e2e/a.spec.ts] [--trace | --trace-no-real]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, splitList } from './lib/args.mjs';
import { capabilityOn, evidenceDir, fillCommand, isTestFile, loadConfig, logsDir, posix, stateDir, ticketDir } from './lib/config.mjs';
import { changedFiles } from './lib/git.mjs';
import { fail, isMain, SKILL_ROOT } from './lib/main.mjs';
import { readState } from './lib/state-io.mjs';
import { checkScope } from './check-scope.mjs';

const WIDE_LABELS = /^(final|verify|review-r\d+|retro)$/;

const stemOf = file => path.posix.basename(file).replace(/\.[^.]+$/, '');
const extOf = file => path.posix.extname(file);

// Sibling tests of a source file, by the common naming rules: a.test.ts, a.spec.ts, __tests__/a.test.ts, test_a.py, a_test.go.
export function candidateTests(file) {
  const dir = path.posix.dirname(file);
  const stem = stemOf(file);
  const ext = extOf(file);
  const names = [`${stem}.test${ext}`, `${stem}.spec${ext}`, `__tests__/${stem}.test${ext}`, `__tests__/${stem}${ext}`, `test_${stem}${ext}`, `${stem}_test${ext}`];
  const local = names.map(name => (dir === '.' ? name : `${dir}/${name}`));
  return ext === '.py' ? [...local, `tests/test_${stem}${ext}`] : local;
}

export function selectTests({ files, config, exists }) {
  const selected = new Set();
  for (const file of files.map(posix)) {
    if (isTestFile(config, file)) {
      if (exists(file)) selected.add(file);
      continue;
    }
    for (const candidate of candidateTests(file)) if (exists(candidate)) selected.add(candidate);
  }
  return [...selected].sort();
}

const isDocOrState = (config, key, file) => [ticketDir(config, key), stateDir(config, key), evidenceDir(config, key)].some(prefix => file.startsWith(`${prefix}/`))
  || /\.(md|txt|png|jpe?g|gif|webm|mp4|zip)$/i.test(file);

export function buildSteps({ config, key, label, files, specs = [], state, trace, traceNoReal, exists, skillRoot = SKILL_ROOT }) {
  const steps = [];
  // why: commands in the config name the skill's own scripts as {skill}, since its install path differs per machine.
  const fill = (template, values) => fillCommand(template, { skill: posix(skillRoot), ...values });
  const commands = config.commands ?? {};
  const wide = WIDE_LABELS.test(label);
  const codeFiles = files.filter(file => !isDocOrState(config, key, file) && exists(file));
  const add = (name, command) => command && steps.push({ name, command });

  if (commands.lintFiles && codeFiles.length) add('lint', fill(commands.lintFiles, { files: codeFiles }));
  else if (commands.lint) add('lint', commands.lint);

  if (wide || config.gate?.typecheckOnSlice) {
    const scoped = capabilityOn(config, 'scoped-typecheck') && config.capabilities['scoped-typecheck'].tool;
    add('typecheck', scoped ? fill(scoped, { files: codeFiles }) : commands.typecheck);
  }

  const related = capabilityOn(config, 'related-tests') && config.capabilities['related-tests'].tool;
  if (related && codeFiles.length) add('tests', fill(related, { files: codeFiles }));
  else {
    const tests = selectTests({ files: codeFiles, config, exists });
    // why: a changed spec file is a test to run, never a reason to skip; a spec that cannot run is red, not skipped.
    const specFiles = tests.length ? [] : files.map(posix).filter(file => isTestFile(config, file));
    const runnable = specFiles.filter(exists);
    if (tests.length && commands.testFiles) add('tests', fill(commands.testFiles, { files: tests }));
    else if (runnable.length && commands.testFiles) add('tests', fill(commands.testFiles, { files: runnable }));
    else if (specFiles.length) steps.push({ name: 'tests', red: `changed spec files cannot run (${runnable.length ? 'commands.testFiles is not configured' : 'not found'}): ${specFiles.join(', ')}` });
    else steps.push({ name: 'tests', skip: tests.length ? 'commands.testFiles is not configured' : 'no test selected for these files' });
  }

  // why: --specs names tests the ticket owns; whether they run depends on the command, not on Playwright (capability e2e only governs its evidence).
  if (specs.length && commands.e2eSpecs) {
    let command = fill(commands.e2eSpecs ?? '', { specs });
    const accepted = (state?.acceptedRedTests ?? []).map(item => item.id).filter(Boolean);
    if (accepted.length && commands.e2eExclude) command = `${command} ${fill(commands.e2eExclude, { pattern: accepted.join('|') })}`;
    if (command) add('e2e', command);
  }

  for (const [name, capability] of Object.entries(config.capabilities ?? {})) {
    if (capability?.enabled && capability.check) add(`cap:${name}`, fill(capability.check, { files: codeFiles, key }));
  }
  const phase = wide ? 'verify' : 'code';
  for (const script of config.projectScripts ?? []) {
    if (script.required && (script.phase === phase || script.phase === 'always')) add(`script:${script.name}`, fill(script.command, { files: codeFiles }));
  }

  steps.push({ name: 'scope', internal: 'scope' });
  if (trace || traceNoReal) {
    const script = posix(path.join(skillRoot, 'scripts', 'check-ac-trace.mjs'));
    steps.push({ name: 'ac-trace', command: `node "${script}" --key ${key}${traceNoReal ? ' --no-real' : ''}` });
  }
  return steps;
}

// The lines worth reading when a step is red: errors, failures and assertion diffs, at most `max`.
export function excerpt(output, max = 12) {
  const lines = output.split(/\r?\n/).filter(line => /(error|fail|✖|✗|×|expected|received|assert|not ok|exception|traceback)/i.test(line));
  return (lines.length ? lines : output.split(/\r?\n/).filter(Boolean).slice(-max)).slice(0, max).map(line => line.slice(0, 300));
}

export function renderSummary({ label, results, green }) {
  const rows = results.map(result => `| ${result.name} | ${result.status} | ${result.seconds ?? '—'} s | ${result.log ? `\`${result.log}\`` : result.note ?? ''} |`);
  const details = results.filter(result => result.status === 'RED' && result.excerpt?.length)
    .map(result => `### ${result.name}\n\n\`\`\`text\n${result.excerpt.join('\n')}\n\`\`\``);
  return [`# Gate ${label}`, '', '| Step | Status | Time | Log / note |', '| --- | --- | --- | --- |', ...rows, '', ...details, '', green ? 'GATE GREEN' : 'GATE RED', ''].join('\n');
}

export function runGate({ config, key, label, files, specs, trace, traceNoReal, cwd = process.cwd() }) {
  const { state } = readState(config, key, cwd);
  const exists = file => existsSync(path.join(cwd, file));
  const steps = buildSteps({ config, key, label, files, specs, state, trace, traceNoReal, exists });
  const rawDir = path.join(os.tmpdir(), 'delivering-tickets', key.toLowerCase(), label);
  mkdirSync(rawDir, { recursive: true });
  const results = [];
  for (const step of steps) {
    if (step.skip) {
      results.push({ name: step.name, status: 'SKIP', note: step.skip });
      continue;
    }
    if (step.red) {
      results.push({ name: step.name, status: 'RED', seconds: 0, excerpt: [step.red], note: step.red });
      continue;
    }
    const started = Date.now();
    if (step.internal === 'scope') {
      const outcome = checkScope({ config, key, cwd });
      const problems = outcome.fatal ? [outcome.fatal] : outcome.problems;
      results.push({ name: 'scope', status: problems.length ? 'RED' : 'GREEN', seconds: 0, excerpt: problems, note: problems.length ? `${problems.length} problem(s)` : 'ok' });
      continue;
    }
    const run = spawnSync(step.command, { cwd, shell: true, encoding: 'utf8', timeout: config.gate?.timeoutMs ?? 900000, maxBuffer: 256 * 1024 * 1024 });
    const output = `$ ${step.command}\n${run.stdout ?? ''}${run.stderr ?? ''}${run.error ? `\n${run.error.message}` : ''}`;
    const log = posix(path.join(rawDir, `${step.name.replace(/[^a-z0-9-]+/gi, '_')}.log`));
    writeFileSync(log, output);
    const green = run.status === 0;
    results.push({ name: step.name, status: green ? 'GREEN' : 'RED', seconds: ((Date.now() - started) / 1000).toFixed(1), log, excerpt: green ? [] : excerpt(output) });
  }
  const green = results.every(result => result.status !== 'RED');
  const summaryDir = path.join(cwd, logsDir(config, key), 'gate', label);
  mkdirSync(summaryDir, { recursive: true });
  const summary = renderSummary({ label, results, green });
  writeFileSync(path.join(summaryDir, 'summary.md'), summary);
  return { results, green, summary, summaryPath: posix(path.relative(cwd, path.join(summaryDir, 'summary.md'))) };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['trace', 'trace-no-real'] });
  if (!args.key || !args.label) fail('Usage: slice-gate.mjs --key <KEY> --label <slice|final|verify|review-rN> [--files a,b] [--specs a,b] [--trace | --trace-no-real]');
  const { config } = loadConfig();
  const files = args.files ? splitList(args.files) : changedFiles();
  const outcome = runGate({ config, key: args.key, label: args.label, files, specs: splitList(args.specs), trace: args.trace === true, traceNoReal: args['trace-no-real'] === true });
  for (const result of outcome.results) {
    console.log(`${result.status.padEnd(5)} ${result.name}${result.seconds ? ` (${result.seconds} s)` : ''}${result.note ? ` — ${result.note}` : ''}`);
    for (const line of result.status === 'RED' ? result.excerpt : []) console.log(`      ${line}`);
    if (result.status === 'RED' && result.log) console.log(`      log: ${result.log}`);
  }
  console.log(`summary: ${outcome.summaryPath}`);
  console.log(outcome.green ? 'GATE GREEN' : 'GATE RED');
  process.exit(outcome.green ? 0 : 1);
}
