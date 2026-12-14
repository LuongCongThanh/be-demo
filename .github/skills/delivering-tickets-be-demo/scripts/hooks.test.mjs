import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { commitMessageProblems, loadRules, matchesGlob, pushProblems, stagedProblems, subjectRegex } from '../hook-templates/git/rules.mjs';
import { fill, testsOf } from '../hook-templates/claude/verify-on-stop.mjs';
import { applyHooks, hookLine, hookManager, planHooks } from './install-hooks.mjs';
import { DEFAULT_CONFIG, mergeConfig } from './lib/config.mjs';
import { makeProject } from './lib/test-helpers.mjs';

// why: a custom marker stands in for focused-test syntax, which this workspace's own guard forbids writing.
const FOCUS = 'FOCUSED_TEST_MARKER';
const rulesWith = (raw = {}) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dt-rules-'));
  writeFileSync(path.join(dir, 'delivery.config.json'), JSON.stringify(raw));
  const rules = loadRules(dir);
  rmSync(dir, { recursive: true, force: true });
  return rules;
};

test('loadRules merges the project config over the template defaults, from a sub-folder too', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dt-rules-'));
  writeFileSync(path.join(dir, 'delivery.config.json'), JSON.stringify({ git: { keyPattern: 'ABC-\\d+' } }));
  mkdirSync(path.join(dir, 'src', 'deep'), { recursive: true });
  const rules = loadRules(path.join(dir, 'src', 'deep'));
  assert.equal(rules.git.keyPattern, 'ABC-\\d+');
  assert.equal(rules.git.commitFormat, '<KEY>: <description>');
  assert.ok(rules.guards.secretPaths.includes('.env'));
  rmSync(dir, { recursive: true, force: true });
});

test('the template defaults match the skill defaults, so a project without overrides gets the same rules', () => {
  const rules = rulesWith({});
  for (const name of ['protectedBranches', 'branchPattern', 'keyPattern', 'commitFormat', 'exemptSubjectPattern']) {
    assert.deepEqual(rules.git[name], DEFAULT_CONFIG.git[name], name);
  }
  assert.equal(rules.testFilePattern, DEFAULT_CONFIG.testFilePattern);
  for (const name of ['forbiddenTestPatterns', 'secretPaths', 'generatedPaths', 'attributionPatterns']) {
    assert.deepEqual(rules.guards[name], DEFAULT_CONFIG.guards[name], name);
  }
});

test('subjectRegex turns commitFormat into a subject check', () => {
  const rules = rulesWith({ git: { keyPattern: 'PROJ-\\d+', commitFormat: '[<KEY>] <type>: <description>' } });
  const regex = subjectRegex(rules);
  assert.ok(regex.test('[PROJ-12] fix: round totals'));
  assert.ok(!regex.test('[OTHER-12] fix: round totals'));
  assert.ok(!regex.test('PROJ-12: round totals'));
});

test('commitMessageProblems checks the subject, exempts git subjects and blocks AI attribution', () => {
  const rules = rulesWith({});
  assert.deepEqual(commitMessageProblems('PROJ-1: add discount rule\n', rules), []);
  assert.deepEqual(commitMessageProblems('# comment\nPROJ-1: add rule\n# more', rules), []);
  assert.deepEqual(commitMessageProblems('Merge branch dev into feat/x', rules), []);
  assert.match(commitMessageProblems('add discount rule', rules)[0], /must match/);
  assert.match(commitMessageProblems('PROJ-1: add rule\n\nGenerated with a tool', rules)[0], /AI tool/);
  assert.equal(commitMessageProblems('PROJ-1: add rule\n\n🤖', rules).length, 1);
  assert.deepEqual(commitMessageProblems('PROJ-1: add rule\n\nGenerated with a tool', rulesWith({ guards: { attributionPatterns: [] } })), []);
});

test('stagedProblems blocks secrets, generated output and forbidden test patterns', () => {
  const rules = rulesWith({ guards: { forbiddenTestPatterns: [FOCUS], generatedPaths: ['dist/'] } });
  const texts = { 'src/a.test.js': `${FOCUS}\n`, 'src/b.test.js': 'ok', 'src/c.js': FOCUS };
  const problems = stagedProblems(['.env.local', 'config/.auth/state.json', 'certs/key.pem', 'dist/app.js', 'src/a.test.js', 'src/b.test.js', 'src/c.js'], rules, file => texts[file] ?? null);
  assert.deepEqual(problems, [
    'secret file staged: .env.local',
    'secret file staged: config/.auth/state.json',
    'secret file staged: certs/key.pem',
    'generated output staged: dist/app.js',
    'focused or skipped test in src/a.test.js',
  ]);
  assert.ok(matchesGlob('deep/dir/.env', '.env'));
  assert.ok(!matchesGlob('src/env.js', '.env'));
});

test('the default forbidden patterns compile and leave plain tests alone', () => {
  const rules = rulesWith({});
  assert.deepEqual(stagedProblems(['src/a.test.js'], rules, () => "it('works', () => {});\n"), []);
});

test('pushProblems blocks protected branches, force pushes and badly named new branches', () => {
  const rules = rulesWith({});
  const zero = '0'.repeat(40);
  const ancestor = (a, b) => a === 'base' && b === 'tip';
  assert.deepEqual(pushProblems([`refs/heads/x tip refs/heads/feat/PROJ-1-x base`], rules, ancestor), []);
  assert.deepEqual(pushProblems([`refs/heads/x tip refs/heads/feat/PROJ-1-x ${zero}`], rules, ancestor), []);
  assert.match(pushProblems([`refs/heads/main tip refs/heads/main base`], rules, ancestor)[0], /protected branch main/);
  assert.match(pushProblems([`refs/heads/x tip refs/heads/feat/PROJ-1-x other`], rules, ancestor)[0], /force push/);
  assert.match(pushProblems([`refs/heads/x tip refs/heads/my_branch ${zero}`], rules, ancestor)[0], /new branch "my_branch"/);
  assert.match(pushProblems([`(delete) ${zero} refs/heads/master base`], rules, ancestor)[0], /protected branch master/);
  assert.deepEqual(pushProblems([`(delete) ${zero} refs/heads/old-name base`, 'refs/tags/v1 tip refs/tags/v1 ' + zero], rules, ancestor), []);
});

test('verify-on-stop finds each edited file\'s own test and fills {files}', () => {
  const project = makeProject({ files: { 'src/a.js': '', 'src/a.test.js': '', 'src/b.ts': '', 'src/b.spec.ts': '', 'py/c.py': '', 'py/test_c.py': '', 'src/d.js': '' } });
  const pattern = new RegExp(DEFAULT_CONFIG.testFilePattern);
  assert.deepEqual(testsOf(['src/a.js', 'src/b.ts', 'py/c.py', 'src/d.js', 'src/a.test.js'], project.root, pattern).sort(), ['py/test_c.py', 'src/a.test.js', 'src/b.spec.ts']);
  assert.equal(fill('jest {files}', ['a b.js', '$&.js']), 'jest "a b.js" "$&.js"');
  project.cleanup();
});

const configOf = raw => mergeConfig(DEFAULT_CONFIG, raw);

test('install-hooks plans only by default, then copies and wires plain git hooks with --write', () => {
  const project = makeProject({ config: { guards: { forbiddenTestPatterns: [FOCUS] } } });
  const config = configOf(project.json('delivery.config.json'));
  const plan = planHooks({ cwd: project.root, config });
  assert.equal(plan.manager.name, 'git');
  const dry = applyHooks(plan, { cwd: project.root });
  assert.equal(dry.written, 0);
  assert.ok(dry.lines.some(line => line.startsWith('PLAN only')));
  assert.ok(!existsSync(path.join(project.root, '.delivery/hooks/git/rules.mjs')));

  const done = applyHooks(plan, { cwd: project.root, write: true });
  assert.equal(done.written, 7);
  assert.ok(done.lines.some(line => line.startsWith('NOTE .git/hooks is not committed')));
  assert.ok(done.lines.at(-1).startsWith('HOOKS DONE'));
  assert.ok(project.read('.git/hooks/commit-msg').includes(hookLine('.delivery/hooks', 'commit-msg')));

  const again = applyHooks(planHooks({ cwd: project.root, config }), { cwd: project.root, write: true });
  assert.equal(again.written, 0);
  assert.ok(again.lines.includes('WIRED .git/hooks/pre-push'));
  project.cleanup();
});

test('the installed git hooks block a bad commit and a focused test, and let a good commit through', () => {
  const project = makeProject({ config: { guards: { forbiddenTestPatterns: [FOCUS] } } });
  const config = configOf(project.json('delivery.config.json'));
  applyHooks(planHooks({ cwd: project.root, config }), { cwd: project.root, write: true });
  const commit = message => spawnSync('git', ['commit', '-q', '-m', message], { cwd: project.root, encoding: 'utf8' });

  project.write('src/a.js', 'export const a = 1;\n');
  project.git('add', '-A');
  const bad = commit('add a');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /commit-msg rejected/);
  assert.equal(commit('PROJ-1: add a').status, 0);

  project.write('src/a.test.js', `${FOCUS}\n`);
  project.git('add', '-A');
  const focused = commit('PROJ-1: add test');
  assert.notEqual(focused.status, 0);
  assert.match(focused.stderr, /focused or skipped test in src\/a.test.js/);
  project.cleanup();
});

test('install-hooks keeps a project-owned copy and reports an overlapping hook until --merge', () => {
  const project = makeProject({ files: { '.husky/commit-msg': 'npx commitlint --edit "$1"\n', '.delivery/hooks/git/rules.mjs': '// edited by the project\n' } });
  const config = configOf({});
  const plan = planHooks({ cwd: project.root, config, guards: ['commit-msg'] });
  assert.equal(plan.manager.name, 'husky');
  const first = applyHooks(plan, { cwd: project.root, write: true });
  assert.ok(first.lines.includes('KEEP .delivery/hooks/git/rules.mjs (project-owned, differs from the template: compare by hand)'));
  assert.ok(first.lines.some(line => line.startsWith('OVERLAP .husky/commit-msg')));
  assert.ok(first.lines.at(-1).startsWith('HOOKS PARTIAL'));
  assert.equal(project.read('.delivery/hooks/git/rules.mjs'), '// edited by the project\n');
  assert.equal(project.read('.husky/commit-msg'), 'npx commitlint --edit "$1"\n');

  applyHooks(planHooks({ cwd: project.root, config, guards: ['commit-msg'] }), { cwd: project.root, write: true, merge: true });
  assert.equal(project.read('.husky/commit-msg'), `npx commitlint --edit "$1"\n${hookLine('.delivery/hooks', 'commit-msg')}\n`);
  project.cleanup();
});

test('install-hooks prints a snippet for lefthook and pre-commit instead of editing their config', () => {
  for (const [file, needle] of [['lefthook.yml', 'delivery-commit-msg:'], ['.pre-commit-config.yaml', 'id: delivery-pre-push']]) {
    const project = makeProject({ files: { [file]: '# project config\n' } });
    const { lines } = applyHooks(planHooks({ cwd: project.root, config: configOf({}) }), { cwd: project.root, write: true });
    assert.ok(lines.some(line => line.startsWith(`MANUAL ${file}`)), file);
    assert.ok(lines.some(line => line.includes(needle)), needle);
    assert.equal(project.read(file), '# project config\n');
    project.cleanup();
  }
});

test('install-hooks adds Claude Code hooks to settings, keeps other settings, and skips Codex', () => {
  const project = makeProject({ files: { '.claude/settings.json': { permissions: { allow: ['Bash(ls)'] } } } });
  const config = configOf({});
  const plan = planHooks({ cwd: project.root, config, guards: [], agentHooks: ['claude', 'codex'] });
  const { lines } = applyHooks(plan, { cwd: project.root, write: true });
  assert.ok(lines.some(line => line.startsWith('SKIP codex agent hooks are not supported')));
  const settings = project.json('.claude/settings.json');
  assert.deepEqual(settings.permissions, { allow: ['Bash(ls)'] });
  assert.equal(settings.hooks.PostToolUse[0].matcher, 'Edit|Write|MultiEdit');
  assert.match(settings.hooks.Stop[0].hooks[0].command, /\.delivery\/hooks\/claude\/verify-on-stop\.mjs/);
  assert.ok(existsSync(path.join(project.root, '.delivery/hooks/claude/edited-files.mjs')));
  project.cleanup();
});

test('install-hooks reports an existing Claude Stop hook as an overlap', () => {
  const settings = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node .claude/hooks/own-stop.mjs' }] }] } };
  const project = makeProject({ files: { '.claude/settings.json': settings } });
  const { lines } = applyHooks(planHooks({ cwd: project.root, config: configOf({}), guards: [], agentHooks: ['claude'] }), { cwd: project.root, write: true });
  assert.ok(lines.some(line => line.startsWith('OVERLAP .claude/settings.json Stop: the project already runs node .claude/hooks/own-stop.mjs')));
  assert.equal(project.json('.claude/settings.json').hooks.Stop.length, 1);
  assert.equal(project.json('.claude/settings.json').hooks.PostToolUse.length, 1);
  project.cleanup();
});

test('the installed Claude hooks track an edit, then keep the agent working while its test is red', () => {
  const project = makeProject({
    config: { commands: { lintFiles: 'node lint.cjs {files}', testFiles: 'node tests.cjs {files}' } },
    files: {
      'lint.cjs': 'process.exit(0);\n',
      'tests.cjs': 'console.log("ran", process.argv.slice(2).join(",")); process.exit(1);\n',
      'src/a.js': 'export const a = 1;\n',
      'src/a.test.js': 'test\n',
    },
  });
  applyHooks(planHooks({ cwd: project.root, config: configOf(project.json('delivery.config.json')), guards: [], agentHooks: ['claude'] }), { cwd: project.root, write: true });
  const session = `dt-test-${process.pid}`;
  const hook = (script, input) =>
    spawnSync(process.execPath, [path.join(project.root, '.delivery/hooks/claude', script)], {
      cwd: project.root,
      input: JSON.stringify(input),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: project.root },
    });
  assert.equal(hook('track-edits.mjs', { session_id: session, tool_input: { file_path: path.join(project.root, 'src/a.js') } }).status, 0);
  assert.equal(hook('verify-on-stop.mjs', { session_id: session, stop_hook_active: true }).status, 0);
  const red = hook('verify-on-stop.mjs', { session_id: session });
  assert.equal(red.status, 2);
  assert.match(red.stderr, /## tests \(1 file\(s\)\)/);
  assert.match(red.stderr, /ran src\/a\.test\.js/);
  project.write('tests.cjs', 'process.exit(0);\n');
  assert.equal(hook('verify-on-stop.mjs', { session_id: session }).status, 0);
  project.cleanup();
});

test('hookManager follows core.hooksPath', () => {
  const project = makeProject({});
  project.git('config', 'core.hooksPath', 'tools/hooks');
  assert.deepEqual(hookManager(project.root), { name: 'git', dir: 'tools/hooks' });
  project.cleanup();
});
