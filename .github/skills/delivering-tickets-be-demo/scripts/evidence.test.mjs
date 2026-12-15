import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { indexPasses } from './check-ac-trace.mjs';
import { isFileKey, mediaFiles, parseTests, playwrightTests, vitestTests, renderIndex, slug, testIdOf, unitRows } from './collect-evidence.mjs';
import { acNumbers, foldersToPrune, isMappedRun, liveSpecAcs } from './evidence-prune.mjs';
import { makeProject, runScript, SPEC } from './lib/test-helpers.mjs';

test('acNumbers reads single ACs and ranges', () => {
  assert.deepEqual(acNumbers('AC1'), [1]);
  assert.deepEqual(acNumbers('AC04-AC06'), [4, 5, 6]);
  assert.deepEqual(acNumbers('AC9–AC10, AC12'), [9, 10, 12]);
  assert.deepEqual(acNumbers('none'), []);
});

test('liveSpecAcs drops removed rows', () => {
  assert.deepEqual(liveSpecAcs(SPEC), [1, 2, 3]);
  assert.deepEqual(liveSpecAcs(SPEC.replace('| Show server total |', '| REMOVED: show server total |')), [1, 3]);
  assert.deepEqual(liveSpecAcs(SPEC.replace('| not a bug (PO) |', '| removed |')), [1, 2]);
  assert.deepEqual(liveSpecAcs(null), []);
});

test('foldersToPrune removes only folders of ACs gone from the spec', () => {
  const runs = [{ folder: 'a', ac: 'AC01' }, { folder: 'b', ac: 'AC09' }, { folder: 'c', ac: 'AC02-AC09' }];
  assert.deepEqual(foldersToPrune({ runs, liveAcs: [1, 2] }), [{ folder: 'b', reason: 'removed (AC not in spec)' }]);
  assert.deepEqual(foldersToPrune({ runs, liveAcs: [] }), []);
  assert.equal(isMappedRun({ test: 'T-1', ac: 'AC01' }, { 'T-1': 'AC01' }), true);
  assert.equal(isMappedRun({ test: 'T-1', ac: 'AC01' }, { 'T-1': 'AC02' }), false);
});

test('slug, file keys and test ids', () => {
  assert.equal(slug('Giảm giá Đơn hàng: 10%!'), 'giam-gia-don-hang-10');
  assert.equal(slug('a'.repeat(10), 4), 'aaaa');
  assert.equal(isFileKey('src/cart.test.js'), true);
  assert.equal(isFileKey('cart_test.py'), true);
  assert.equal(isFileKey('TC-CART-001'), false);
  const map = { 'TC-CART-001': 'AC01', 'shows the total': 'AC02' };
  assert.equal(testIdOf('TC-CART-001: applies 10%', map), 'TC-CART-001');
  assert.equal(testIdOf('[TC-CART-001] applies 10%', map), 'TC-CART-001');
  assert.equal(testIdOf('shows the total', map), 'shows the total');
  assert.equal(testIdOf('TC-CART-002: other', map), null);
  assert.equal(testIdOf('no id here', map), null);
});

test('playwrightTests walks nested suites and keeps the last retry', () => {
  const report = {
    suites: [{
      specs: [{ title: 'TC-A-001: first', tests: [{ results: [{ status: 'failed', duration: 100, errors: [{ message: 'old' }] }, { status: 'passed', duration: 1234 }] }] }],
      suites: [{ specs: [{ title: 'TC-A-002: second', tests: [{ results: [{ status: 'failed', duration: 50, errors: [{ message: '\u001b[31mExpected 1\u001b[39m\nReceived 2' }] }] }, { results: [] }] }] }],
    }],
  };
  assert.deepEqual(playwrightTests(report).map(({ title, status, error, seconds }) => ({ title, status, error, seconds })), [
    { title: 'TC-A-001: first', status: 'PASS', error: '', seconds: 1.2 },
    { title: 'TC-A-002: second', status: 'FAIL', error: 'Expected 1', seconds: 0.1 },
  ]);
  assert.deepEqual(playwrightTests({}), []);
});

test('testIdOf accepts an id followed by a space or a parenthesis (K3)', () => {
  const map = { 'TC-CUST-001': 'AC01' };
  assert.equal(testIdOf('TC-CUST-001 (AC01): lists customers', map), 'TC-CUST-001');
  assert.equal(testIdOf('TC-CUST-001(AC01) lists', map), 'TC-CUST-001');
  assert.equal(testIdOf('TC-CUST-001 lists', map), 'TC-CUST-001');
});

test('vitestTests reads the Vitest JSON reporter and parseTests auto-detects it (K3)', () => {
  const report = { testResults: [{ assertionResults: [
    { title: 'TC-A-001 (AC01): ok', status: 'passed', duration: 1234, failureMessages: [] },
    { title: 'TC-A-002: bad', status: 'failed', duration: 50, failureMessages: ['\u001b[31mExpected 1\u001b[39m\nReceived 2'] },
    { title: 'later', status: 'pending', failureMessages: [] },
  ] }] };
  const rows = vitestTests(report).map(({ title, status, error, seconds }) => ({ title, status, error, seconds }));
  assert.deepEqual(rows, [{ title: 'TC-A-001 (AC01): ok', status: 'PASS', error: '', seconds: 1.2 }, { title: 'TC-A-002: bad', status: 'FAIL', error: 'Expected 1', seconds: 0.1 }]);
  assert.equal(parseTests(report).length, 2);
  assert.equal(parseTests({ suites: [{ specs: [{ title: 'TC-A-001: x', tests: [{ results: [{ status: 'passed' }] }] }] }] }).length, 1);
});

test('mediaFiles names each attachment after what it shows', () => {
  const files = mediaFiles([
    { name: 'step-cart opened', path: '/r/1.png' },
    { name: 'screenshot', path: '/r/2.png' },
    { name: 'video', path: '/r/v.webm' },
    { name: 'trace', path: '/r/t.zip' },
    { name: 'step-total shown', path: '/r/3.png' },
    { name: 'stdout', path: '/r/out.txt' },
    { name: 'video' },
  ], 'K_AC01_t');
  assert.deepEqual(files.map(file => file.name), ['K_AC01_t_01-cart-opened.png', 'K_AC01_t_final.png', 'K_AC01_t_video.webm', 'K_AC01_t_trace.zip', 'K_AC01_t_02-total-shown.png']);
});

test('unitRows and renderIndex', () => {
  const map = { 'src/a.test.js': 'AC01', 'src/gone.test.js': 'AC02', 'TC-1': 'AC03' };
  const exists = file => file === 'src/a.test.js';
  assert.deepEqual(unitRows({ map, verifyGreen: true, exists }).map(row => `${row.test} ${row.result} ${row.error}`), ['src/a.test.js PASS ', 'src/gone.test.js FAIL test file not found']);
  assert.deepEqual(unitRows({ map, verifyGreen: false, exists }).map(row => row.error), ['verify gate not green', 'test file not found']);
  const index = renderIndex('K-1', [
    { ac: 'AC02', test: 'TC-2', kind: 'e2e', result: 'FAIL', error: 'a | b', files: [], folder: 'e2e/AC02/tc-2/' },
    { ac: 'AC01', test: 'src/a.test.js', kind: 'unit', result: 'PASS', error: '', files: ['x.png'], folder: 'logs/' },
  ]);
  assert.match(index, /\| AC01 \| src\/a\.test\.js \| unit \| PASS \| — \| x\.png \| `logs\/` \|\n\| AC02 \| TC-2 \| e2e \| FAIL \| a \\\| b \| — \| `e2e\/AC02\/tc-2\/` \|/);
  assert.deepEqual(indexPasses(index).all, ['AC01']);
});

const RESULTS = root => ({
  suites: [{
    specs: [
      { title: 'TC-CART-001: shows the server total', tests: [{ results: [{ status: 'passed', duration: 900, attachments: [{ name: 'screenshot', path: path.join(root, 'raw', 'shot.png') }] }] }] },
      { title: 'TC-CART-002: hides the total on error', tests: [{ results: [{ status: 'failed', duration: 300, errors: [{ message: 'Error: total missing\n  at x' }] }] }] },
      { title: 'unrelated smoke test', tests: [{ results: [{ status: 'passed', duration: 10 }] }] },
    ],
  }],
});

test('collect-evidence CLI builds the index, prunes removed ACs and honours evidence.media', () => {
  const project = makeProject({
    config: { evidence: { media: false, maxFileMB: 5 } },
    files: {
      'docs/tickets/PROJ-1/PROJ-1-spec.md': SPEC,
      'src/discount.test.js': 'ok',
      'raw/shot.png': 'png-bytes',
      '.delivery/proj-1/evidence-map.json': { 'TC-CART-001': 'AC02', 'TC-CART-002': 'AC02', 'src/discount.test.js': 'AC01' },
      '.delivery/proj-1/logs/gate/verify/summary.md': '# Gate verify\n\nGATE GREEN\n',
      'evidence/PROJ-1/e2e/AC09/tc-old-001/meta.json': { ac: 'AC09', test: 'TC-OLD-001', title: 'old', kind: 'e2e', result: 'PASS', error: '', files: [] },
      'evidence/PROJ-1/e2e/AC01/tc-moved-001/meta.json': { ac: 'AC01', test: 'TC-MOVED-001', title: 'moved', kind: 'e2e', result: 'PASS', error: '', files: [] },
    },
  });
  try {
    project.write('e2e-results.json', RESULTS(project.root));
    let result = runScript(project, 'collect-evidence.mjs', ['--key', 'PROJ-1', '--results', 'e2e-results.json']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^PASS e2e\/AC02\/tc-cart-001$/m);
    assert.match(result.out, /^FAIL e2e\/AC02\/tc-cart-002$/m);
    assert.match(result.out, /^removed \(AC not in spec\) e2e\/AC09\/tc-old-001$/m);
    assert.match(result.out, /INDEX: evidence\/PROJ-1\/INDEX\.md \(3 rows, 1 FAIL\)/);
    assert.match(result.out, /kept, not indexed .*: e2e\/AC01\/tc-moved-001/);
    assert.match(result.out, /unmapped \(not collected\): unrelated smoke test/);
    assert.equal(existsSync(path.join(project.root, 'evidence/PROJ-1/e2e/AC09')), false);
    assert.equal(project.read('evidence/PROJ-1/logs/verify-summary.md'), '# Gate verify\n\nGATE GREEN\n');
    assert.deepEqual(readdirSync(path.join(project.root, 'evidence/PROJ-1/e2e/AC02/tc-cart-001')), ['meta.json']);
    const meta = project.json('evidence/PROJ-1/e2e/AC02/tc-cart-002/meta.json');
    assert.equal(meta.error, 'Error: total missing');
    const index = project.read('evidence/PROJ-1/INDEX.md');
    assert.match(index, /\| AC01 \| src\/discount\.test\.js \| unit \| PASS \|/);
    assert.match(index, /\| AC02 \| TC-CART-002 \| e2e \| FAIL \| Error: total missing \|/);
    assert.deepEqual(indexPasses(index).all, ['AC01', 'AC02']);

    project.write('delivery.config.json', { evidence: { media: true, maxFileMB: 0.000001 } });
    result = runScript(project, 'collect-evidence.mjs', ['--key', 'PROJ-1', '--results', 'e2e-results.json', '--kind', 'real']);
    assert.equal(result.code, 0, result.out);
    const realFolder = path.join(project.root, 'evidence/PROJ-1/real/AC02/tc-cart-001');
    assert.deepEqual(readdirSync(realFolder).sort(), ['PROJ-1_AC02_tc-cart-001-shows-the-server-total_final.png', 'meta.json']);
    assert.match(result.out, /^LARGE evidence\/PROJ-1\/real\/AC02\/tc-cart-001\/PROJ-1_AC02_tc-cart-001-shows-the-server-total_final\.png .* MB: ask the user/m);
    assert.deepEqual(indexPasses(project.read('evidence/PROJ-1/INDEX.md')).real, ['AC02']);

    assert.equal(runScript(project, 'collect-evidence.mjs', ['--key', 'PROJ-1', '--kind', 'mocked']).code, 2);
    assert.equal(runScript(project, 'collect-evidence.mjs', []).code, 2);
  } finally {
    project.cleanup();
  }
});

test('collect-evidence without a map or a green verify gate', () => {
  const project = makeProject({ files: { 'docs/tickets/PROJ-1/PROJ-1-spec.md': SPEC, 'src/a.test.js': 'x' } });
  try {
    let result = runScript(project, 'collect-evidence.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /MISSING \.delivery\/proj-1\/evidence-map\.json/);
    project.write('.delivery/proj-1/evidence-map.json', { 'src/a.test.js': 'AC01' });
    result = runScript(project, 'collect-evidence.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /WARN no verify gate summary/);
    assert.match(project.read('evidence/PROJ-1/INDEX.md'), /\| AC01 \| src\/a\.test\.js \| unit \| FAIL \| verify gate not green \|/);
  } finally {
    project.cleanup();
  }
});
