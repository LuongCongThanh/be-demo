// Fixtures for script tests: a throwaway git project with a config, a state and docs, and a runner for the CLIs.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SKILL_ROOT } from './main.mjs';

export const SCRIPTS = path.join(SKILL_ROOT, 'scripts');

export function makeProject({ config = {}, files = {}, git = true, commit = true } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dt-test-'));
  const run = args => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (git) {
    run(['init', '-q', '-b', 'main']);
    run(['config', 'user.email', 'test@example.com']);
    run(['config', 'user.name', 'Test']);
    run(['config', 'commit.gpgsign', 'false']);
    run(['config', 'core.autocrlf', 'false']);
  }
  const project = {
    root,
    write(file, content) {
      const full = path.join(root, file);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, typeof content === 'string' || Buffer.isBuffer(content) ? content : `${JSON.stringify(content, null, 2)}\n`);
      return full;
    },
    read: file => readFileSync(path.join(root, file), 'utf8'),
    json: file => JSON.parse(readFileSync(path.join(root, file), 'utf8')),
    git: (...args) => {
      const result = run(args);
      if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
      return result.stdout.trim();
    },
    commitAll(message = 'init') {
      run(['add', '-A']);
      const result = run(['commit', '-q', '-m', message]);
      if (result.status !== 0) throw new Error(`commit failed: ${result.stderr}${result.stdout}`);
      return run(['rev-parse', 'HEAD']).stdout.trim();
    },
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
  if (config !== null) project.write('delivery.config.json', config);
  for (const [file, content] of Object.entries(files)) project.write(file, content);
  if (git && commit) project.commitAll();
  return project;
}

export function runScript(project, script, args = [], { env = {} } = {}) {
  const result = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    cwd: project.root,
    encoding: 'utf8',
    env: { ...process.env, CLAUDECODE: '', CLAUDE_CODE_SESSION_ID: '', CLAUDE_CODE_ENTRYPOINT: '', DT_AGENT: '', DT_SESSION_ID: '', ...env },
  });
  return { code: result.status, out: `${result.stdout}${result.stderr}`, stdout: result.stdout, stderr: result.stderr };
}

export const baseState = (overrides = {}) => ({
  key: 'PROJ-1',
  title: 'Demo ticket',
  type: 'story',
  phase: 'plan',
  mode: 'lite',
  branch: 'feat/PROJ-1-demo',
  next: 'write the plan',
  gates: { g1: null, g2: null },
  slices: [],
  blocked: [],
  commits: [],
  sources: {},
  ...overrides,
});

export const SPEC = `# PROJ-1: Demo — Spec

## 1. What the ticket does

Adds a discount rule.

## 2. AC table

| AC | Short text | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Discount 10% over 100 | local | — | compute | cart | — |
| AC02 | Show server total | display | returns total | show | cart | — |
| AC03 | Old rule kept | not a bug (PO) | — | — | — | — |

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |

## 4. Screens / modules

Cart.

## 5. Questions and decisions

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | rounding | up / down | down | | | no |

## 6. Plan (lite mode only)

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | \`src/discount.js\` | add rule | \`src/discount.test.js\`: 10% over 100 | — | — | — |
| AC02 | \`src/cart.js\` | show total | \`src/cart.test.js\`: total shown | — | — | — |

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
`;
