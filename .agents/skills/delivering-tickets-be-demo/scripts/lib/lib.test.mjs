import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectAgent, sessionId } from './agent.mjs';
import { parseArgs, splitList } from './args.mjs';
import { capabilityOn, DEFAULT_CONFIG, fillCommand, isE2eFile, isTestFile, loadConfig, mergeConfig, statePath, ticketDoc } from './config.mjs';
import { changedFiles, currentBranch, stagedFiles, ticketBase } from './git.mjs';
import { backticked, column, firstTable, hasSection, isFilled, section, splitRow } from './markdown.mjs';
import { markSession } from './state-io.mjs';
import { makeProject } from './test-helpers.mjs';

test('parseArgs reads values, booleans, repeated flags and positionals', () => {
  const args = parseArgs(['pos', '--key', 'A-1', '--fix', '--set', 'a=1', '--set', 'b=2'], { booleans: ['fix'], repeated: ['set'] });
  assert.deepEqual(args, { _: ['pos'], key: 'A-1', fix: true, set: ['a=1', 'b=2'] });
  assert.throws(() => parseArgs(['--key']), /needs a value/);
  assert.throws(() => parseArgs(['--key', '--other']), /needs a value/);
  assert.deepEqual(splitList(' a, b ,,c'), ['a', 'b', 'c']);
  assert.deepEqual(splitList(undefined), []);
});

test('mergeConfig deep-merges objects and replaces arrays and scalars', () => {
  const merged = mergeConfig(DEFAULT_CONFIG, { git: { baseBranch: 'dev' }, e2ePaths: ['tests/e2e/'], language: 'en' });
  assert.equal(merged.git.baseBranch, 'dev');
  assert.equal(merged.git.commitFormat, DEFAULT_CONFIG.git.commitFormat);
  assert.deepEqual(merged.e2ePaths, ['tests/e2e/']);
  assert.equal(merged.language, 'en');
  assert.equal(mergeConfig({ a: 1 }, undefined).a, 1);
});

test('loadConfig falls back to defaults when the file is missing', () => {
  const project = makeProject({ config: null, git: false });
  try {
    const missing = loadConfig(project.root);
    assert.equal(missing.exists, false);
    assert.equal(missing.config.paths.state, '.delivery');
    project.write('delivery.config.json', { paths: { tickets: 'docs/reports' } });
    const found = loadConfig(project.root);
    assert.equal(found.exists, true);
    assert.equal(ticketDoc(found.config, 'PROJ-1', 'spec'), 'docs/reports/PROJ-1/PROJ-1-spec.md');
    assert.equal(statePath(found.config, 'PROJ-1'), '.delivery/proj-1/state.json');
  } finally {
    project.cleanup();
  }
});

test('fillCommand quotes lists and leaves unknown placeholders', () => {
  assert.equal(fillCommand('jest {files} --x {other}', { files: ['a b.js', 'c.js'] }), 'jest "a b.js" "c.js" --x {other}');
  assert.equal(fillCommand('run {n}', { n: 3 }), 'run 3');
});

test('capability, test-file and e2e-file helpers follow the config', () => {
  const config = mergeConfig(DEFAULT_CONFIG, { capabilities: { e2e: { enabled: true }, a11y: { enabled: false } } });
  assert.equal(capabilityOn(config, 'e2e'), true);
  assert.equal(capabilityOn(config, 'a11y'), false);
  assert.equal(capabilityOn(config, 'missing'), false);
  for (const file of ['src/a.test.ts', 'src/b.spec.jsx', 'tests/test_cart.py', 'pkg/cart_test.go', 'x/y_test.py']) assert.equal(isTestFile(config, file), true, file);
  for (const file of ['src/a.ts', 'src/testing.ts', 'docs/test.md']) assert.equal(isTestFile(config, file), false, file);
  assert.equal(isE2eFile(config, 'e2e/cart.spec.ts'), true);
  assert.equal(isE2eFile(config, 'src/e2e.ts'), false);
});

test('markdown helpers read sections, tables, escaped pipes and backticks', () => {
  const doc = '# T\n\n## 1. One\n\ntext\n\n## 2. Two\n\n| A | B |\n| --- | --- |\n| x \\| y | `f.js` and `g.js` |\n\n## 10. Ten\n\nlast\n';
  assert.equal(section(doc, 1).trim(), 'text');
  assert.equal(section(doc, 10).trim(), 'last');
  assert.equal(section(doc, 3), '');
  assert.equal(hasSection(doc, 2), true);
  assert.equal(hasSection(doc, 1 + 2), false);
  const rows = firstTable(section(doc, 2));
  assert.deepEqual(rows, [{ A: 'x \\| y', B: '`f.js` and `g.js`' }]);
  assert.equal(column(rows[0], /^B$/), '`f.js` and `g.js`');
  assert.equal(column(rows[0], /^Z$/), '');
  assert.deepEqual(backticked(rows[0].B), ['f.js', 'g.js']);
  assert.deepEqual(splitRow('| a | b |'), ['a', 'b']);
  assert.deepEqual(firstTable('no table'), []);
  for (const value of ['—', '-', '', '  ', '–']) assert.equal(isFilled(value), false, JSON.stringify(value));
  assert.equal(isFilled('x'), true);
});

test('detectAgent and sessionId read the environment', () => {
  assert.equal(detectAgent({ DT_AGENT: 'codex', CLAUDECODE: '1' }), 'codex');
  assert.equal(detectAgent({ CLAUDECODE: '1' }), 'claude');
  assert.equal(detectAgent({ CODEX_HOME: '/x' }), 'codex');
  assert.equal(detectAgent({ COPILOT_AGENT: '1' }), 'copilot');
  assert.equal(detectAgent({}), 'unknown');
  assert.equal(detectAgent({ DT_AGENT: 'other' }), 'unknown');
  assert.equal(sessionId({ CLAUDE_CODE_SESSION_ID: 's1' }), 's1');
  assert.equal(sessionId({}), null);
});

test('markSession records a session once', () => {
  const state = { sessions: [] };
  const once = markSession(state, { id: 's1', agent: 'claude' }, 't0');
  assert.deepEqual(once.sessions, [{ id: 's1', agent: 'claude', since: 't0' }]);
  assert.equal(markSession(once, { id: 's1', agent: 'claude' }, 't1'), once);
  assert.equal(markSession(state, {}, 't0'), state);
});

test('git helpers list changed, staged and untracked files', () => {
  const project = makeProject({ files: { 'a.txt': 'a', 'b.txt': 'b' } });
  try {
    assert.equal(currentBranch(project.root), 'main');
    project.write('a.txt', 'changed');
    project.write('new.txt', 'n');
    project.write('b.txt', 'staged');
    project.git('add', 'b.txt');
    assert.deepEqual(changedFiles({ cwd: project.root }), ['a.txt', 'b.txt', 'new.txt']);
    assert.deepEqual(stagedFiles(project.root), ['b.txt']);
  } finally {
    project.cleanup();
  }
});

test('changedFiles works before the first commit', () => {
  const project = makeProject({ commit: false, files: { 'x.txt': 'x' } });
  try {
    assert.ok(changedFiles({ cwd: project.root }).includes('x.txt'));
  } finally {
    project.cleanup();
  }
});

test('ticketBase is the merge-base with the base branch, HEAD without one, null before any commit', () => {
  const project = makeProject({ files: { 'a.txt': 'a' } });
  try {
    const base = project.git('rev-parse', 'HEAD');
    project.git('switch', '-q', '-c', 'feat/x');
    project.write('a.txt', 'b');
    project.commitAll('work');
    assert.equal(ticketBase({ baseBranch: 'main', cwd: project.root }), base);
    project.git('update-ref', 'refs/remotes/origin/main', base);
    assert.equal(ticketBase({ baseBranch: 'main', cwd: project.root }), base);
    assert.equal(ticketBase({ baseBranch: 'develop', cwd: project.root }), 'HEAD');
  } finally {
    project.cleanup();
  }
  const empty = makeProject({ commit: false });
  try {
    assert.equal(ticketBase({ cwd: empty.root }), null);
  } finally {
    empty.cleanup();
  }
});
