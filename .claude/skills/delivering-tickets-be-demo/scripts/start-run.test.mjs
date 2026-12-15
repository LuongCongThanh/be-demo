import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { companionNames, companionStatus, installedSkills, skillRoots } from './lib/companions.mjs';
import { SKILL_ROOT } from './lib/main.mjs';
import { baseState, makeProject, runScript } from './lib/test-helpers.mjs';
import { openSliceLines, sourceLine } from './start-run.mjs';
import { sha256 } from './source-fingerprint.mjs';

const COMPANIONS = companionNames(SKILL_ROOT);

// A fake home with skills installed where each agent looks for them.
function makeHome(project, { skip = [], dir = '.claude/plugins/cache/mattpocock/skills' } = {}) {
  for (const name of COMPANIONS.filter(item => !skip.includes(item))) {
    project.write(`home/${dir}/${name}/SKILL.md`, `---\nname: ${name}\ndescription: x\n---\nbody\n`);
  }
  return path.join(project.root, 'home');
}

const env = (home, extra = {}) => ({ DT_HOME: home, DT_AGENT: 'claude', ...extra });

test('companionNames reads the companion table', () => {
  assert.ok(COMPANIONS.includes('grilling'));
  assert.ok(COMPANIONS.includes('tdd'));
  assert.ok(COMPANIONS.length >= 8);
  assert.deepEqual(companionNames(os.tmpdir()), []);
});

test('skillRoots lists each agent\'s folders and config extras', () => {
  const roots = skillRoots('codex', { home: '/h', cwd: '/p', extra: { codex: ['~/custom', 'tools/skills'] } }).map(root => root.split(path.sep).join('/'));
  for (const expected of ['/h/.agents/skills', '/h/.codex/skills', '/p/.agents/skills', '/h/custom', '/p/tools/skills']) {
    assert.ok(roots.some(root => root.endsWith(expected)), expected);
  }
  assert.ok(skillRoots('copilot', { home: '/h', cwd: '/p' }).some(root => root.split(path.sep).join('/').endsWith('/h/.copilot/skills')));
  assert.ok(skillRoots('unknown', { home: '/h', cwd: '/p' }).length > skillRoots('claude', { home: '/h', cwd: '/p' }).length);
});

test('installedSkills reads frontmatter names and skips node_modules', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dt-skills-'));
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  try {
    write('a/tdd/SKILL.md', '---\nname: "tdd"\n---\n');
    write('a/folder-name/SKILL.md', 'no frontmatter');
    write('a/node_modules/hidden/SKILL.md', '---\nname: hidden\n---\n');
    const { names, searched } = installedSkills([path.join(root, 'a'), path.join(root, 'missing')]);
    assert.deepEqual([...names].sort(), ['folder-name', 'tdd']);
    assert.equal(searched.length, 1);
    assert.deepEqual(companionStatus({ required: ['tdd', 'pr', 'grilling'], installed: new Set(['tdd', 'mattpocock-skills:grilling']) }).missing, ['pr']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('sourceLine and openSliceLines', () => {
  assert.equal(sourceLine({}), null);
  assert.equal(sourceLine({ ticket: { updated: '2026-01-02' }, spec: { version: 7 }, api: { sha256: 'abcdef0123456789' }, note: 'manual' }), 'SOURCES ticket 2026-01-02 · spec 7 · api abcdef012345 · note manual');
  const now = Date.parse('2026-01-01T01:00:00Z');
  assert.deepEqual(openSliceLines({ slices: [{ id: 'S1', status: 'code', startedAt: '2026-01-01T00:30:00Z' }, { id: 'S2', status: 'code' }, { id: 'S3', status: 'done' }] }, now), [
    'SLICE OPEN S1 (started 30 min ago): check for a sub-agent still working on it before starting another',
    'SLICE OPEN S2 (start time unknown): check for a sub-agent still working on it before starting another',
  ]);
});

test('start-run without a config sends the agent to onboarding', () => {
  const project = makeProject({ config: null, files: { 'a.txt': 'a' } });
  try {
    const result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /NO CONFIG delivery\.config\.json/);
    assert.match(result.out, /READ .*\/reference\/onboarding\.md/);
  } finally {
    project.cleanup();
  }
});

test('start-run with no state: agent, companions and phase 1', () => {
  const project = makeProject({ files: { 'a.txt': 'a' } });
  try {
    const home = makeHome(project, { dir: '.agents/skills' });
    let result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home, { DT_AGENT: 'codex' }) });
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^AGENT codex$/m);
    assert.match(result.out, /READ .*\/reference\/agents\/codex\.md/);
    assert.match(result.out, new RegExp(`COMPANIONS OK \\(${COMPANIONS.length}\\)`));
    assert.match(result.out, /NO STATE for PROJ-1/);
    assert.match(result.out, /READ .*\/phases\/1-spec\.md/);

    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1', '--agent', 'claude'], { env: env(home) });
    assert.match(result.out, /COMPANION UNVERIFIED: no skill folder found for agent claude/);

    const partial = makeHome(project, { skip: ['tdd'] });
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(partial) });
    assert.equal(result.code, 1);
    assert.match(result.out, /^COMPANION MISSING tdd$/m);
    assert.match(result.out, /READ .*\/reference\/companion-skills\.md/);

    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: { DT_HOME: home } });
    assert.match(result.out, /AGENT unknown: pass --agent claude\|codex\|copilot/);
    assert.equal(runScript(project, 'start-run.mjs', ['--key', 'PROJ-1', '--agent', 'vim']).code, 2);
    assert.equal(runScript(project, 'start-run.mjs', []).code, 2);
  } finally {
    project.cleanup();
  }
});

test('start-run on a healthy state records the session once and names the phase file', () => {
  const project = makeProject({ files: { '.delivery/proj-1/state.json': baseState({ sources: { ticket: { updated: '2026-01-02' } } }) } });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-demo');
    const home = makeHome(project);
    let result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home, { DT_SESSION_ID: 's-1' }) });
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^PHASE plan \(lite\) \| next: write the plan$/m);
    assert.match(result.out, /^STATE OK$/m);
    assert.match(result.out, /^BRANCH OK feat\/PROJ-1-demo$/m);
    assert.match(result.out, /^SESSION recorded \(1 sessions\)$/m);
    assert.match(result.out, /^SOURCES ticket 2026-01-02$/m);
    assert.match(result.out, /READ .*\/phases\/2-plan\.md/);
    assert.doesNotMatch(result.out, /resume\.md/);
    assert.equal(project.json('.delivery/proj-1/state.json').sessions[0].agent, 'claude');
    runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home, { DT_SESSION_ID: 's-1' }) });
    assert.equal(project.json('.delivery/proj-1/state.json').sessions.length, 1);
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home) });
    assert.match(result.out, /WARN no session id from the agent/);
  } finally {
    project.cleanup();
  }
});

test('start-run names the project gotchas in code, verify and review (K5)', () => {
  const files = { 'docs/delivery/gotchas/b.md': 'b', 'docs/delivery/gotchas/a.md': 'a', 'docs/delivery/gotchas/skip.txt': 'x' };
  const project = makeProject({ files: { ...files, '.delivery/proj-1/state.json': baseState({ phase: 'code' }) } });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-demo');
    const home = makeHome(project);
    let result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home, { DT_SESSION_ID: 's-1' }) });
    assert.match(result.out, /^READ docs\/delivery\/gotchas\/a\.md\nREAD docs\/delivery\/gotchas\/b\.md$/m);
    assert.doesNotMatch(result.out, /skip\.txt/);
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'plan' }));
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home, { DT_SESSION_ID: 's-1' }) });
    assert.doesNotMatch(result.out, /gotchas/);
  } finally {
    project.cleanup();
  }
});

test('start-run flags problems and sends the agent to resume.md', () => {
  const project = makeProject({ files: { 'src/a.js': 'a' } });
  try {
    const home = makeHome(project);
    project.git('switch', '-q', '-c', 'feat/PROJ-1-demo');
    project.write('src/a.js', 'b');
    const sha = project.commitAll('PROJ-1: add a');
    project.git('update-ref', 'refs/remotes/origin/feat/PROJ-1-demo', sha);
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'plan', commits: [{ sha: 'deadbeefdeadbeef', date: '2026-01-01' }] }));
    let result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home) });
    assert.equal(result.code, 1);
    assert.match(result.out, /COMMITS STALE deadbeefdeadbeef not on HEAD .*PROJ-1 commits on HEAD: [0-9a-f]+ PROJ-1: add a/);
    assert.match(result.out, /STATE MISMATCH phase plan but PROJ-1 commits are on origin\/feat\/PROJ-1-demo: [0-9a-f]+/);
    assert.match(result.out, /READ .*\/reference\/resume\.md/);

    project.git('switch', '-q', 'main');
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'code', mode: 'x', currentSlice: 'S1', slices: [{ id: 'S1', status: 'code', startedAt: '2026-01-01T00:00:00Z' }] }));
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home) });
    assert.equal(result.code, 1);
    assert.match(result.out, /^BRANCH RED: on main, state\.branch is feat\/PROJ-1-demo$/m);
    assert.match(result.out, /^STATE RED$/m);
    assert.match(result.out, /^FAIL state: mode must be lite \| full$/m);
    assert.match(result.out, /^SLICE OPEN S1 \(started \d+ min ago\)/m);
    assert.match(result.out, /READ .*\/phases\/3-code\.md/);

    project.git('switch', '-q', 'feat/PROJ-1-demo');
    project.write('.delivery/proj-1/sources/spec.md', 'v1');
    project.write('.delivery/proj-1/source-fingerprints.json', { '.delivery/proj-1/sources/spec.md': sha256('v0') });
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'done', commits: [{ sha, date: '2026-01-01' }], sources: { spec: { snapshot: '.delivery/proj-1/sources/spec.md', version: 3 } } }));
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home) });
    assert.equal(result.code, 1);
    assert.match(result.out, /^FINGERPRINT FAIL$/m);
    assert.match(result.out, /^FAIL fingerprint: changed \.delivery\/proj-1\/sources\/spec\.md$/m);
    assert.match(result.out, /READ .*\/reference\/resume\.md/);
    assert.doesNotMatch(result.out, /phases\/7-done\.md/);

    project.write('.delivery/proj-1/source-fingerprints.json', { '.delivery/proj-1/sources/spec.md': sha256('v1') });
    result = runScript(project, 'start-run.mjs', ['--key', 'PROJ-1'], { env: env(home) });
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^FINGERPRINT OK \(1 files\)$/m);
  } finally {
    project.cleanup();
  }
});
