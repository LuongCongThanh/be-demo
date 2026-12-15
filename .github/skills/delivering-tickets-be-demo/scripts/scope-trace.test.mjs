import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexPasses, namedTestFiles, sizeProblems, traceProblems } from './check-ac-trace.mjs';
import { classifyScope, scopeProblems } from './check-scope.mjs';
import { DEFAULT_CONFIG, mergeConfig } from './lib/config.mjs';
import { baseState, makeProject, runScript, SPEC } from './lib/test-helpers.mjs';
import { buildManifest, compareManifest, isClean, sha256, sourceFiles } from './source-fingerprint.mjs';
import { addedTitles, formatTitles } from './test-titles.mjs';

const config = mergeConfig(DEFAULT_CONFIG, { sharedPaths: ['src/shared/'], localePaths: ['locales/'] });

test('classifyScope sorts changed files', () => {
  const planned = '`src/discount.js` `src/shared/money.js` and Cart.tsx';
  const files = [
    'src/discount.js', 'src/discount.test.js', 'src/components/Cart.tsx', 'src/other.js', 'src/shared/money.js', 'src/shared/date.js',
    'docs/tickets/PROJ-1/PROJ-1-spec.md', '.delivery/proj-1/state.json', 'evidence/PROJ-1/INDEX.md', 'e2e/cart.spec.ts',
    'locales/en.json', 'src/__snapshots__/a.snap', 'GLOSSARY.md', 'docs/adr/0001-x.md', 'src/asked.js', 'wip/notes.md', 'old.txt',
  ];
  const state = { acceptedPreexisting: ['wip/', 'old.txt'] };
  const result = classifyScope({ files, config, key: 'PROJ-1', state, planned, userFiles: ['src/asked.js'] });
  assert.deepEqual(result.planned, ['src/discount.js', 'src/components/Cart.tsx']);
  assert.deepEqual(result.shared, ['src/shared/money.js', 'src/shared/date.js']);
  assert.deepEqual(result.requested, ['src/asked.js']);
  assert.deepEqual(result.unplanned, ['src/other.js']);
  assert.deepEqual(result.skipped, ['wip/notes.md', 'old.txt']);
  assert.equal(result.plumbing.length, 9);
  assert.deepEqual(scopeProblems(result, planned), [
    "unplanned file src/other.js: add it to its AC's plan row, or revert it",
    'shared file src/shared/date.js is not in the plan (needs G1)',
  ]);
});

test('classifyScope treats the ticket source file as plumbing (K6)', () => {
  const state = { sources: { ticket: { kind: 'markdown', ref: 'docs/plan/tasks/101-x.md' } } };
  const result = classifyScope({ files: ['docs/plan/tasks/101-x.md', 'docs/plan/tasks/102-y.md'], config, key: '101', state, planned: '' });
  assert.deepEqual(result.plumbing, ['docs/plan/tasks/101-x.md']);
  assert.deepEqual(result.unplanned, ['docs/plan/tasks/102-y.md']);
  const jira = classifyScope({ files: ['PROJ-1'], config, key: 'K', state: { sources: { ticket: { kind: 'jira', ref: 'PROJ-1' } } }, planned: '' });
  assert.deepEqual(jira.unplanned, ['PROJ-1']);
});

test('classifyScope keeps a test of an unplanned file out of plumbing', () => {
  const result = classifyScope({ files: ['src/other.test.js'], config, key: 'PROJ-1', state: {}, planned: '`src/discount.js`' });
  assert.deepEqual(result.unplanned, ['src/other.test.js']);
});

test('traceProblems checks rows, owners, files and TC ids', () => {
  const acOwners = new Map([['AC1', 'local'], ['AC2', 'display'], ['AC3', 'not a bug (PO)'], ['AC4', 'local']]);
  const rows = [
    { ac: 'AC1', unit: '`src/a.test.js`: case', e2e: 'TC-A-001', visual: '—', real: '—' },
    { ac: 'AC2', unit: '—', e2e: '—', visual: '—', real: 'TC-07' },
    { ac: 'AC9', unit: 'x', e2e: '', visual: '', real: '' },
  ];
  const requirementsOf = owner => ({ unit: owner === 'local', e2e: owner === 'local', real: owner === 'display' });
  const problems = traceProblems({ acOwners, rows, requirementsOf, fileExists: file => file !== 'src/a.test.js', tcFound: tc => tc === 'TC-A-001', noReal: false });
  assert.deepEqual(problems, [
    'AC1: test file src/a.test.js does not exist',
    "AC2: TC-07 not found in the ticket's E2E files",
    'AC4: no row in the test table',
    'AC9: test row for an AC the spec does not have',
  ]);
  const noReal = traceProblems({ acOwners: new Map([['AC2', 'display']]), rows: [{ ac: 'AC2', unit: '', e2e: '', visual: '', real: '' }], requirementsOf, fileExists: () => true, tcFound: () => false, noReal: true });
  assert.deepEqual(noReal, []);
  const missing = traceProblems({ acOwners: new Map([['AC1', 'local']]), rows: [{ ac: 'AC1', unit: '—', e2e: '', visual: '', real: '' }], requirementsOf, fileExists: () => true, tcFound: () => true, noReal: false });
  assert.deepEqual(missing, ['AC1: needs a unit / component test', 'AC1: needs an E2E test']);
});

test('sizeProblems counts characters, not bytes (K8)', () => {
  const text = 'ệ'.repeat(8);
  assert.deepEqual(sizeProblems({ spec: { file: 's.md', text } }, { spec: 10 }), []);
});

test('trace helpers: named test files, sizes, index passes', () => {
  assert.deepEqual(namedTestFiles('`src/a.test.js`: case and `b_test.py` and `not a file`'), ['src/a.test.js', 'b_test.py']);
  assert.deepEqual(sizeProblems({ spec: { file: 's.md', text: 'x'.repeat(11) }, plan: { file: 'p.md', text: null } }, { spec: 10 }), ['s.md is 11 chars, over the spec cap of 10 chars']);
  const index = '| AC | Test | Kind | Result |\n| --- | --- | --- | --- |\n| AC1-AC2 | t | unit | PASS |\n| AC3 | t | real | PASS |\n| AC4 | t | e2e | FAIL |\n';
  assert.deepEqual(indexPasses(index), { all: ['AC1', 'AC2', 'AC3'], real: ['AC3'] });
});

test('fingerprint manifest detects added, changed, removed and missing files', () => {
  assert.equal(sha256('a'), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
  assert.deepEqual(compareManifest({ a: '1', b: '2', c: '3' }, { a: '1', b: '9', d: '4', e: null }), { added: ['d'], changed: ['b'], removed: ['c'], missing: ['e'] });
  assert.equal(isClean(compareManifest({ a: '1' }, { a: '1' })), true);
  const project = makeProject({ git: false, files: { '.delivery/k/sources/ticket.md': 't', '.delivery/k/sources/mockups/a.png': 'png' } });
  try {
    const files = sourceFiles({ state: { sources: { ticket: { snapshot: '.delivery/k/sources/ticket.md' }, spec: null } }, ticketRoot: '.delivery/k', cwd: project.root });
    assert.deepEqual(files, ['.delivery/k/sources/mockups/a.png', '.delivery/k/sources/ticket.md']);
    assert.equal(buildManifest(['.delivery/k/sources/ticket.md', 'missing.md'], project.root)['missing.md'], null);
  } finally {
    project.cleanup();
  }
});

test('addedTitles groups added test titles by test file', () => {
  const diff = [
    '+++ b/src/a.test.js', '+describe(\'cart\', () => {', '+  it(\'applies 10%\', () => {', '+  const x = 1;', '+  it.each([1, 2])(\'rounds %d\', () => {',
    '+++ b/src/a.js', '+  it(\'not a test file\')', '+++ b/tests/test_cart.py', '+def test_total():', '+++ /dev/null', '+it(\'deleted\')',
  ].join('\n');
  const groups = addedTitles(diff, file => /test/.test(file));
  assert.deepEqual([...groups.keys()], ['src/a.test.js', 'tests/test_cart.py']);
  assert.equal(groups.get('src/a.test.js').length, 3);
  assert.equal(formatTitles(new Map([['f', ['a', 'b']]])), '## f\na\nb');
});

test('CLIs: check-scope, check-ac-trace, fingerprint and test-titles', () => {
  const project = makeProject({
    config: { capabilities: { e2e: { enabled: true } } },
    files: {
      'docs/tickets/PROJ-1/PROJ-1-spec.md': SPEC.replace('| — | — | — |\n| AC02', '| TC-CART-001 | — | — |\n| AC02'),
      '.delivery/proj-1/state.json': baseState({ phase: 'code', currentSlice: 'S1', slices: [{ id: 'S1', status: 'code' }], sources: { ticket: { kind: 'markdown', snapshot: '.delivery/proj-1/sources/ticket.md' } } }),
      '.delivery/proj-1/sources/ticket.md': 'ticket',
      'src/discount.js': 'old',
    },
  });
  try {
    const base = project.git('rev-parse', 'HEAD');
    project.write('src/discount.js', 'new');
    project.write('src/discount.test.js', "it('10% over 100', () => {})\n");
    project.write('src/cart.test.js', "it('total shown', () => {})\n");
    project.write('e2e/cart.spec.ts', "test('TC-CART-001 discount shown', () => {})\n");
    project.write('src/cart.js', 'x');

    let result = runScript(project, 'check-scope.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /SCOPE OK \(planned 4 · requested 0 · plumbing 1 /);
    project.write('src/stray.js', 'x');
    result = runScript(project, 'check-scope.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL scope: unplanned file src\/stray\.js/);

    result = runScript(project, 'check-ac-trace.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /AC TRACE OK \(spec \d+ chars\)/);
    project.write('e2e/cart.spec.ts', "test('renamed', () => {})\n");
    result = runScript(project, 'check-ac-trace.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /AC01: TC-CART-001 not found/);

    result = runScript(project, 'check-source-fingerprint.mjs', ['--key', 'PROJ-1', '--check']);
    assert.equal(result.code, 1);
    assert.match(result.out, /no source-fingerprints\.json/);
    assert.equal(runScript(project, 'check-source-fingerprint.mjs', ['--key', 'PROJ-1', '--update']).code, 0);
    assert.match(runScript(project, 'check-source-fingerprint.mjs', ['--key', 'PROJ-1', '--check']).out, /FINGERPRINT OK \(1 files\)/);
    project.write('.delivery/proj-1/sources/ticket.md', 'edited');
    result = runScript(project, 'check-source-fingerprint.mjs', ['--key', 'PROJ-1', '--check']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL fingerprint: changed \.delivery\/proj-1\/sources\/ticket\.md/);
    assert.equal(runScript(project, 'check-source-fingerprint.mjs', ['--key', 'PROJ-1']).code, 2);

    project.git('add', '-A');
    result = runScript(project, 'test-titles.mjs', ['--base', base]);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /## src\/discount\.test\.js\nit\('10% over 100'/);
    assert.match(result.out, /## e2e\/cart\.spec\.ts/);
    assert.equal(runScript(project, 'test-titles.mjs', []).code, 2);
  } finally {
    project.cleanup();
  }
});
