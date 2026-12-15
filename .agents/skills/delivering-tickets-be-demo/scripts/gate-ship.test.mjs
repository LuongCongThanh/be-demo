import assert from 'node:assert/strict';
import { test } from 'node:test';
import { branchProblems, commitSubjectRegex, foreignCommits, slug } from './check-ship.mjs';
import { globToRegex, matchesGlob, stagedProblems } from './check-staged.mjs';
import { reportProblems } from './check-report.mjs';
import { DEFAULT_CONFIG, mergeConfig } from './lib/config.mjs';
import { baseState, makeProject, runScript, SPEC } from './lib/test-helpers.mjs';
import { emptySections, placeholders } from './report-quality.mjs';
import { buildSteps, candidateTests, excerpt, renderSummary, selectTests } from './slice-gate.mjs';

const config = mergeConfig(DEFAULT_CONFIG, {
  commands: { lintFiles: 'lint {files}', lint: 'lint-all', typecheck: 'tsc', testFiles: 'jest {files}', e2eSpecs: 'pw {specs}', e2eExclude: '--grep-invert "{pattern}"' },
  capabilities: { e2e: { enabled: true }, i18n: { enabled: true, check: 'i18n-check {files}' }, a11y: { enabled: false, check: 'never' } },
  projectScripts: [{ name: 'format', command: 'fmt {files}', phase: 'code', required: true }, { name: 'audit', command: 'audit', phase: 'verify', required: true }, { name: 'seed', command: 'seed', phase: 'code', required: false }],
});

// why: the project's own guard blocks the literal focus / skip markers in this repo, so the forbidden-test rule is
// exercised through a project-defined pattern; the rule reads its patterns from the config either way.
const FOCUS_MARKER = 'FOCUSED_TEST_MARKER';
const focusConfig = { guards: { forbiddenTestPatterns: [FOCUS_MARKER] } };

test('candidateTests and selectTests follow common naming rules', () => {
  assert.deepEqual(candidateTests('src/a.ts'), ['src/a.test.ts', 'src/a.spec.ts', 'src/__tests__/a.test.ts', 'src/__tests__/a.ts', 'src/test_a.ts', 'src/a_test.ts']);
  assert.ok(candidateTests('app/cart.py').includes('tests/test_cart.py'));
  assert.deepEqual(candidateTests('a.go').slice(0, 1), ['a.test.go']);
  const existing = new Set(['src/a.test.ts', 'src/b.spec.ts', 'tests/test_cart.py', 'src/c.test.ts']);
  assert.deepEqual(selectTests({ files: ['src/a.ts', 'src/b.ts', 'cart.py', 'src/c.test.ts', 'src/gone.test.ts'], config, exists: file => existing.has(file) }), ['src/a.test.ts', 'src/b.spec.ts', 'src/c.test.ts', 'tests/test_cart.py']);
});

test('buildSteps builds a slice gate from the config', () => {
  const steps = buildSteps({ config, key: 'PROJ-1', label: 'S1', files: ['src/a.ts', 'docs/tickets/PROJ-1/PROJ-1-spec.md', 'missing.ts'], specs: ['e2e/a.spec.ts'], state: { acceptedRedTests: [{ id: 'TC-A-009' }] }, exists: file => ['src/a.ts', 'src/a.test.ts', 'docs/tickets/PROJ-1/PROJ-1-spec.md'].includes(file), skillRoot: '/skill' });
  assert.deepEqual(steps.map(step => step.name), ['lint', 'tests', 'e2e', 'cap:i18n', 'script:format', 'scope']);
  assert.equal(steps[0].command, 'lint "src/a.ts"');
  assert.equal(steps[1].command, 'jest "src/a.test.ts"');
  assert.equal(steps[2].command, 'pw "e2e/a.spec.ts" --grep-invert "TC-A-009"');
  assert.equal(steps[3].command, 'i18n-check "src/a.ts"');
});

test('buildSteps runs --specs through commands.e2eSpecs whenever it is configured (K1)', () => {
  const api = mergeConfig(config, { capabilities: { e2e: { enabled: false } } });
  const steps = buildSteps({ config: api, key: 'K', label: 'S1', files: ['src/a.ts'], specs: ['test/a.e2e-spec.ts'], exists: () => true, skillRoot: '/s' });
  assert.equal(steps.find(step => step.name === 'e2e').command, 'pw "test/a.e2e-spec.ts"');
  const none = mergeConfig(config, { commands: { e2eSpecs: '' } });
  assert.ok(!buildSteps({ config: none, key: 'K', label: 'S1', files: ['src/a.ts'], specs: ['x.spec.ts'], exists: () => true, skillRoot: '/s' }).some(step => step.name === 'e2e'));
});

test('buildSteps turns "no test selected" into RED when a changed file is a spec that cannot run (K2)', () => {
  const steps = buildSteps({ config, key: 'K', label: 'S1', files: ['test/a.e2e.spec.ts'], exists: () => false, skillRoot: '/s' });
  const tests = steps.find(step => step.name === 'tests');
  assert.match(tests.red, /test\/a\.e2e\.spec\.ts/);
  assert.equal(tests.skip, undefined);
  const plain = buildSteps({ config, key: 'K', label: 'S1', files: ['src/a.ts'], exists: file => file === 'src/a.ts', skillRoot: '/s' });
  assert.equal(plain.find(step => step.name === 'tests').skip, 'no test selected for these files');
});

test('buildSteps widens for final, verify and review rounds', () => {
  const steps = buildSteps({ config, key: 'PROJ-1', label: 'final', files: [], exists: () => false, traceNoReal: true, skillRoot: '/skill' });
  assert.deepEqual(steps.map(step => step.name), ['lint', 'typecheck', 'tests', 'cap:i18n', 'script:audit', 'scope', 'ac-trace']);
  assert.equal(steps[0].command, 'lint-all');
  assert.equal(steps[2].skip, 'no test selected for these files');
  assert.match(steps.at(-1).command, /check-ac-trace\.mjs" --key PROJ-1 --no-real$/);
  const related = mergeConfig(config, { capabilities: { 'related-tests': { enabled: true, tool: 'jest --findRelatedTests {files}' }, 'scoped-typecheck': { enabled: true, tool: 'tsc-scoped {files}' } } });
  const wide = buildSteps({ config: related, key: 'K', label: 'verify', files: ['a.ts'], exists: () => true, trace: true, skillRoot: '/s' });
  assert.equal(wide.find(step => step.name === 'tests').command, 'jest --findRelatedTests "a.ts"');
  assert.equal(wide.find(step => step.name === 'typecheck').command, 'tsc-scoped "a.ts"');
  assert.match(wide.at(-1).command, /--key K$/);
  const bare = buildSteps({ config: DEFAULT_CONFIG, key: 'K', label: 'S1', files: ['a.ts'], exists: () => true, skillRoot: '/s' });
  assert.deepEqual(bare.map(step => step.skip ?? step.name), ['commands.testFiles is not configured', 'scope']);
});

test('excerpt and renderSummary keep only what is worth reading', () => {
  assert.deepEqual(excerpt('ok\nError: boom\nfine\nExpected 1\n'), ['Error: boom', 'Expected 1']);
  assert.deepEqual(excerpt('a\nb\nc', 2), ['b', 'c']);
  const summary = renderSummary({ label: 'S1', green: false, results: [{ name: 'lint', status: 'RED', seconds: '1.0', log: '/tmp/l.log', excerpt: ['Error: x'] }, { name: 'tests', status: 'SKIP', note: 'none' }] });
  assert.match(summary, /\| lint \| RED \| 1\.0 s \| `\/tmp\/l\.log` \|/);
  assert.match(summary, /\| tests \| SKIP \| — s \| none \|/);
  assert.match(summary, /### lint\n\n```text\nError: x\n```/);
  assert.match(summary, /GATE RED\n$/);
});

test('commit subject regex, slug and branch rules', () => {
  const regex = commitSubjectRegex('<KEY>: <description>', 'PROJ-1');
  assert.equal(regex.test('PROJ-1: add discount'), true);
  assert.equal(regex.test('PROJ-12: add discount'), false);
  assert.equal(commitSubjectRegex('feat(<KEY>): <description>', 'A-1').test('feat(A-1): x'), true);
  assert.equal(slug('Giảm giá 10% cho đơn > 100!'), 'giam-gia-10-cho-don-100');
  assert.deepEqual(branchProblems({ branch: 'feat/PROJ-1-x', config: DEFAULT_CONFIG, key: 'PROJ-1' }), []);
  assert.match(branchProblems({ branch: 'main', config: DEFAULT_CONFIG, key: 'PROJ-1', title: 'Add X' })[0], /protected.*feat\/PROJ-1-add-x/);
  assert.match(branchProblems({ branch: 'my-branch', config: DEFAULT_CONFIG, key: 'PROJ-1', title: 'Add X' })[0], /rename to feat\/PROJ-1-add-x/);
  assert.deepEqual(branchProblems({ branch: 'my-branch', config: DEFAULT_CONFIG, key: 'PROJ-1', onOrigin: true }), []);
  assert.deepEqual(branchProblems({ branch: '', config: DEFAULT_CONFIG, key: 'K' }), ['no branch checked out']);
});

test('foreignCommits keeps only commits that are not the ticket\'s', () => {
  const log = 'aaaa111 PROJ-1: mine\nbbbb222 other work\ncccc333 Merge branch x\ndddd444 retro note';
  assert.deepEqual(foreignCommits(log, { key: 'PROJ-1', ticketShas: ['dddd444'] }), [{ sha: 'bbbb222', subject: 'other work' }]);
});

test('glob matching and staged problems', () => {
  assert.equal(globToRegex('**/.auth/**').test('e2e/.auth/user.json'), true);
  assert.equal(globToRegex('**/*.pem').test('a/b/c.pem'), true);
  assert.equal(globToRegex('src/?.js').test('src/a.js'), true);
  assert.equal(matchesGlob('config/.env.local', '.env.*'), true);
  assert.equal(matchesGlob('src/env.ts', '.env'), false);
  const staged = mergeConfig(config, { guards: { generatedPaths: ['playwright-report/'], ...focusConfig.guards } });
  const texts = { '.delivery/proj-1/logs/x.md': 'token "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"', 'src/a.test.ts': `${FOCUS_MARKER}('x')` };
  const problems = stagedProblems({
    files: ['.env', 'playwright-report/index.html', 'evidence/PROJ-1/v.webm', 'evidence/PROJ-1/ok.webm', '.delivery/proj-1/logs/x.md', 'src/a.test.ts', 'src/a.ts'],
    config: staged, key: 'PROJ-1', state: { approvedLargeFiles: ['evidence/PROJ-1/ok.webm'] },
    readStaged: file => texts[file] ?? 'plain', sizeOf: file => (file.endsWith('.webm') ? 6 * 1024 * 1024 : 10),
  });
  assert.deepEqual(problems.map(problem => `${problem.kind} ${problem.file}`), [
    'secret .env', 'generated playwright-report/index.html', 'large evidence/PROJ-1/v.webm', 'token .delivery/proj-1/logs/x.md', 'focus src/a.test.ts',
  ]);
});

test('default forbidden-test patterns compile', () => {
  for (const source of DEFAULT_CONFIG.guards.forbiddenTestPatterns) assert.doesNotThrow(() => new RegExp(source));
  assert.ok(DEFAULT_CONFIG.guards.forbiddenTestPatterns.length >= 2);
});

const REPORT = `# PROJ-1: Report

|  |  |
| --- | --- |
| Ticket | PROJ-1 |
| Results | unit 4/4 · e2e 0/0 |

## 1. Summary

All good.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | rule | a.test.js | — | ✅ | \`evidence/PROJ-1/INDEX.md\` |
| AC02 | total | — | — | ⏸ blocked | — |

## 3. External requests

AC02 waits for the totals API.

## 4. Code review

None.

## 5. Risks and open items

None.

## 6. Data left on shared environments

None.

## 7. Re-run

\`\`\`bash
npm test
\`\`\`
`;

test('report quality helpers', () => {
  assert.deepEqual(placeholders('a <n> b `<code>` <br> <https://x> <!-- c -->\n```\n<in fence>\n```\n<yyyy-mm-dd>'), [{ line: 1, text: '<n>' }, { line: 5, text: '<yyyy-mm-dd>' }]);
  assert.deepEqual(emptySections('## A\n\n## B\ntext\n### C\n\n## D\n### E\nx'), ['A', 'C']);
});

test('reportProblems accepts a complete report and names every gap', () => {
  const acOwners = new Map([['AC01', 'local'], ['AC02', 'display'], ['AC03', 'not a bug (PO)']]);
  const blocker = { ac: 'AC02', decision: 'continue' };
  assert.deepEqual(reportProblems({ report: REPORT, acOwners, state: { blocked: [blocker] }, limit: 10240 }), []);
  const broken = REPORT.replace('unit 4/4 · e2e 0/0', 'unit <n>/<n>').replace('| ✅ | `evidence/PROJ-1/INDEX.md` |', '| ✅ | — |').replace('npm test', '').replace('## 6. Data left on shared environments\n\nNone.\n\n', '');
  const problems = reportProblems({ report: broken, acOwners: new Map([...acOwners, ['AC04', 'local']]), state: { blocked: [] }, limit: 100 });
  for (const expected of [
    'section 6 is missing', 'line 6: template placeholder <n>', 'header "Results" needs final test counts (n/n)', 'AC01: a passing AC needs its evidence path',
    'AC02: marked blocked but state.blocked has no item for it', 'AC04: no row in section 2', 'section 7 needs the re-run commands in a code block',
  ]) assert.ok(problems.includes(expected), expected);
  assert.ok(problems.some(problem => /over the cap of 100 chars/.test(problem)));
  const noRequest = reportProblems({ report: REPORT.replace('AC02 waits for the totals API.', 'Nothing.'), acOwners, state: { blocked: [blocker] }, limit: 0 });
  assert.deepEqual(noRequest, ['AC02: blocker needs its request in section 3']);
  const badResult = reportProblems({ report: REPORT.replace('| ✅ |', '| maybe |'), acOwners, state: { blocked: [blocker] } });
  assert.deepEqual(badResult, ['AC01: result must be ✅ / ❌ / ⏸']);
});

test('CLIs: slice-gate, check-report, check-ship, check-staged', () => {
  const project = makeProject({
    config: { commands: { lintFiles: 'node tools/ok.js {files}', testFiles: 'node tools/check.js {files}' }, git: { protectedBranches: ['main'] }, ...focusConfig },
    files: {
      'tools/ok.js': 'console.log("lint ok")\n',
      'tools/check.js': 'const bad = process.argv.slice(2).filter(f => require("fs").readFileSync(f, "utf8").includes("FAIL"));\nif (bad.length) { console.error("Error: failing " + bad.join(",")); process.exit(1) }\nconsole.log("tests ok")\n',
      'docs/tickets/PROJ-1/PROJ-1-spec.md': SPEC,
      'docs/tickets/PROJ-1/PROJ-1-report.md': REPORT,
      '.delivery/proj-1/state.json': baseState({ phase: 'ship', blocked: [{ ac: 'AC02', summary: 's', since: '2026-01-01', request: 'r', recheck: 'c', decision: 'continue', resumePhase: 'verify' }] }),
      'src/discount.js': 'v1',
      'src/discount.test.js': 'ok',
    },
  });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-demo');
    project.write('src/discount.js', 'v2');
    let result = runScript(project, 'slice-gate.mjs', ['--key', 'PROJ-1', '--label', 'S1', '--files', 'src/discount.js']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /GREEN lint/);
    assert.match(result.out, /GREEN tests/);
    assert.match(result.out, /GATE GREEN/);
    assert.match(project.read('.delivery/proj-1/logs/gate/S1/summary.md'), /GATE GREEN/);

    project.write('src/discount.test.js', 'FAIL');
    result = runScript(project, 'slice-gate.mjs', ['--key', 'PROJ-1', '--label', 'S1', '--files', 'src/discount.js']);
    assert.equal(result.code, 1);
    assert.match(result.out, /RED {3}tests/);
    assert.match(result.out, /Error: failing src\/discount\.test\.js/);
    assert.match(result.out, /GATE RED/);
    assert.equal(runScript(project, 'slice-gate.mjs', ['--key', 'PROJ-1']).code, 2);

    result = runScript(project, 'check-report.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /REPORT OK/);

    project.write('src/discount.test.js', 'ok');
    project.commitAll('PROJ-1: add discount');
    const sha = project.git('rev-parse', 'HEAD');
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'ship', branch: 'feat/PROJ-1-demo', commits: [{ sha, date: '2026-01-01' }] }));
    project.commitAll('PROJ-1: state');
    result = runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /SHIP OK/);
    project.git('commit', '-q', '--allow-empty', '-m', 'unrelated work');
    result = runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL commits: commits on the branch that are not this ticket's: [0-9a-f]{7} unrelated work/);
    assert.match(runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1', '--branch-only']).out, /SHIP OK/);
    project.git('switch', '-q', 'main');
    result = runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1', '--branch-only']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL branch: main is protected/);

    project.write('.env', 'SECRET=1');
    project.write('src/x.test.js', `${FOCUS_MARKER}('x')`);
    project.git('add', '-f', '.env', 'src/x.test.js');
    result = runScript(project, 'check-staged.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL staged: secret file staged: \.env/);
    assert.match(result.out, /FAIL staged: focused or skipped test in src\/x\.test\.js/);
    project.git('reset', '-q');
    project.write('src/y.js', 'fine');
    project.git('add', 'src/y.js');
    assert.match(runScript(project, 'check-staged.mjs', ['--key', 'PROJ-1']).out, /STAGED OK \(1 files\)/);
  } finally {
    project.cleanup();
  }
});

test('check-ship: a sha amended away is not red while a commit with the key is on the branch (K4)', () => {
  const project = makeProject({ config: { git: { protectedBranches: ['main'] } }, files: { 'a.txt': '1' } });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-demo');
    project.write('a.txt', '2');
    project.commitAll('PROJ-1: add a');
    const sha = project.git('rev-parse', 'HEAD');
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'done', branch: 'feat/PROJ-1-demo', commits: [{ sha, date: '2026-01-01' }] }));
    project.commitAll('PROJ-1: state');
    project.git('commit', '-q', '--amend', '-m', 'PROJ-1: add a and state');
    let result = runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.doesNotMatch(result.out, /not on HEAD/);
    project.git('reset', '-q', '--hard', 'main');
    project.write('.delivery/proj-1/state.json', baseState({ phase: 'done', branch: 'feat/PROJ-1-demo', commits: [{ sha, date: '2026-01-01' }] }));
    project.commitAll('PROJ-1: only state');
    project.git('commit', '-q', '--amend', '-m', 'chore: renamed');
    result = runScript(project, 'check-ship.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL commits: not on HEAD/);
  } finally {
    project.cleanup();
  }
});

test('check-staged --fix unstages generated output', () => {
  const project = makeProject({ config: { guards: { generatedPaths: ['report/'] } }, files: { 'a.txt': 'a' } });
  try {
    project.write('report/index.html', '<html>');
    project.git('add', 'report/index.html');
    const result = runScript(project, 'check-staged.mjs', ['--key', 'PROJ-1', '--fix']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /UNSTAGED 1 generated file/);
    assert.equal(project.git('diff', '--cached', '--name-only'), '');
  } finally {
    project.cleanup();
  }
});

test('buildSteps fills {skill} with the skill folder in config commands', () => {
  const withSkill = mergeConfig(DEFAULT_CONFIG, {
    commands: { testFiles: 'jest {files}' },
    capabilities: { boundaries: { enabled: true, check: 'node {skill}/capabilities/boundaries/scripts/check-boundaries.mjs {files}' } },
  });
  const steps = buildSteps({ config: withSkill, key: 'K', label: 'S1', files: ['src/a.ts'], exists: () => true, skillRoot: '/opt/skill' });
  assert.equal(steps.find(step => step.name === 'cap:boundaries').command, 'node /opt/skill/capabilities/boundaries/scripts/check-boundaries.mjs "src/a.ts"');
});
