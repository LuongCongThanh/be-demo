import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evidenceCoverage } from './ac-coverage.mjs';
import { acTestRequirements, hasOwner, isDeliverable } from './ac-types.mjs';
import { addRow, setDecision } from './spec-decision.mjs';
import { expandAcIds, expandIds } from './tc-ids.mjs';
import { analyseTestDesign, layerAvailable } from './test-rule-engine.mjs';
import { analyseTestDesignTrace } from './test-design-trace.mjs';
import { plannedText, specAcs, testRows } from './lib/ticket-docs.mjs';
import { baseState, makeProject, runScript, SPEC } from './lib/test-helpers.mjs';

test('AC owners and their test requirements', () => {
  assert.equal(hasOwner('local + display', 'display'), true);
  assert.equal(hasOwner('local (existing)', 'local'), true);
  assert.equal(isDeliverable('external'), true);
  assert.equal(isDeliverable('not a bug (PO)'), false);
  assert.equal(isDeliverable('REMOVED local'), false);
  assert.deepEqual(acTestRequirements('local', {}), { unit: true, e2e: false, real: false });
  assert.deepEqual(acTestRequirements('local', { e2e: true }), { unit: true, e2e: true, real: false });
  assert.deepEqual(acTestRequirements('local (existing)', { e2e: true }), { unit: true, e2e: false, real: false });
  assert.deepEqual(acTestRequirements('display', { realApi: true }), { unit: false, e2e: false, real: true });
  assert.deepEqual(acTestRequirements('external', {}), { unit: false, e2e: false, real: false });
});

test('TC and AC ids, ranges included', () => {
  assert.deepEqual(expandIds('TC-LOGIN-001..003 and TC-CART-010, TC-A-2'), ['TC-LOGIN-001', 'TC-LOGIN-002', 'TC-LOGIN-003', 'TC-CART-010', 'TC-A-2']);
  assert.deepEqual(expandIds('TC-07 real'), ['TC-07']);
  assert.deepEqual(expandIds('none here'), []);
  assert.deepEqual(expandAcIds('AC1-AC3, AC09–AC10 and AC5'), ['AC1', 'AC2', 'AC3', 'AC09', 'AC10', 'AC5']);
});

test('evidenceCoverage finds missing, stale and orphan ACs', () => {
  assert.deepEqual(evidenceCoverage({ deliverableAcs: ['AC1', 'AC2', 'AC3'], passAcs: ['AC1', 'AC9'], realPassAcs: ['AC2'], acceptedBlockedAcs: ['AC2', 'AC8'] }), {
    missing: ['AC3'], staleBlockers: ['AC2'], orphanEvidence: ['AC9'], orphanBlockers: ['AC8'],
  });
});

const good = {
  id: 'AC1',
  traits: ['numeric-boundary', 'ui-change'],
  layers: ['unit', 'component'],
  techniques: ['boundary-value'],
  techniqueChecks: { 'boundary-value': [{ variable: 'total', points: ['99', '100', '101'] }] },
  cases: ['10% off at 100'],
};

test('analyseTestDesign accepts a complete AC and explains every gap', () => {
  assert.deepEqual(analyseTestDesign([good], { enabled: new Set() }), []);
  const problems = analyseTestDesign([
    { id: 'X', traits: [], layers: [], cases: [] },
    { id: 'AC2', traits: ['user-flow', 'nope'], layers: ['unit', 'warp'], techniques: ['magic'], cases: ['x'] },
    { id: 'AC3', traits: ['validation'], layers: ['unit'], techniques: ['equivalence-partition'], techniqueChecks: {}, cases: ['x'] },
    { id: 'AC4', traits: ['ui-change'], layers: ['component', 'component'], cases: ['x'] },
  ], { enabled: new Set(['e2e']) });
  for (const expected of [
    'acs[0].id must match AC<digits>', 'X: traits must not be empty', 'X: layers must not be empty', 'X: cases must name at least one observable outcome',
    'AC2: user-flow requires layer mocked-e2e', 'AC2: unknown trait nope', 'AC2: unknown layer warp', 'AC2: unknown technique magic',
    'AC3: equivalence-partition requires non-empty valid and invalid arrays', 'AC4: layers must not contain duplicates',
  ]) assert.ok(problems.includes(expected), expected);
  assert.ok(analyseTestDesign([good, good]).includes('AC ids must be unique'));
});

test('analyseTestDesign follows capabilities', () => {
  const flow = { id: 'AC1', traits: ['user-flow'], layers: ['unit'], cases: ['x'] };
  assert.deepEqual(analyseTestDesign([flow], { enabled: new Set() }), []);
  assert.deepEqual(analyseTestDesign([flow], { enabled: new Set(['e2e']) }), ['AC1: user-flow requires layer mocked-e2e']);
  assert.deepEqual(analyseTestDesign([{ ...flow, layers: ['visual'] }], { enabled: new Set() }), ['AC1: layer visual needs capability visual, which is off']);
  assert.equal(layerAvailable('unit', new Set()), true);
  assert.equal(layerAvailable('a11y', new Set(['a11y'])), true);
});

test('analyseTestDesign checks technique data', () => {
  const ac = (technique, checks) => ({ id: 'AC1', traits: ['business-rule'], layers: ['unit'], techniques: [technique], techniqueChecks: checks, cases: ['x'] });
  assert.deepEqual(analyseTestDesign([ac('decision-table', { 'decision-table': { conditions: ['a', 'b'], rules: [{ when: { a: 1, b: 2 }, outcome: 'o' }, { when: { a: 0, b: 2 }, outcome: 'p' }] } })]), []);
  assert.ok(analyseTestDesign([ac('decision-table', { 'decision-table': { conditions: ['a', 'b'], rules: [{ when: { a: 1 }, outcome: 'o' }, { when: { a: 0, b: 1 }, outcome: 'p' }] } })])[0].includes('decision-table requires'));
  assert.deepEqual(analyseTestDesign([ac('state-transition', { 'state-transition': { valid: [{ from: 'A', event: 'e', to: 'B', outcome: 'o' }], invalid: [{ from: 'B', event: 'e', outcome: 'no' }] } })]), []);
  assert.ok(analyseTestDesign([ac('state-transition', { 'state-transition': { valid: [], invalid: [] } })])[0].includes('state-transition requires'));
  assert.ok(analyseTestDesign([ac('boundary-value', { 'boundary-value': [{ variable: 'x', points: [] }] })])[0].includes('boundary-value requires'));
  assert.deepEqual(analyseTestDesign([ac('boundary-value', undefined)]), ['AC1: techniqueChecks object is required for declared techniques']);
});

test('analyseTestDesignTrace compares the manifest with the test table', () => {
  const acOwners = new Map([['AC1', 'local'], ['AC2', 'display'], ['AC3', 'not a bug (PO)']]);
  const designAcs = [{ id: 'AC1', layers: ['unit'] }, { id: 'AC3', layers: ['unit'] }];
  const rows = [{ ac: 'AC1', unit: '`a.test.js`', e2e: 'TC-A-001', visual: '—', real: '' }, { ac: 'AC1', unit: 'x', e2e: '', visual: '', real: '' }];
  const problems = analyseTestDesignTrace({ acOwners, designAcs, testRows: rows });
  for (const expected of ['AC1: duplicate rows in the test table', 'AC2: missing from test-design.json', 'AC3: test-design entry is not a deliverable spec AC', 'AC2: missing from the test table']) {
    assert.ok(problems.includes(expected), expected);
  }
  const mismatch = analyseTestDesignTrace({ acOwners: new Map([['AC1', 'local']]), designAcs: [{ id: 'AC1', layers: ['unit', 'visual'] }], testRows: [{ ac: 'AC1', unit: 'x', e2e: 'TC-A-001', visual: '', real: '' }] });
  assert.deepEqual(mismatch, ['AC1: plan e2e test has no matching manifest layer', 'AC1: manifest layer for visual has no test in the plan']);
  assert.deepEqual(analyseTestDesignTrace({ acOwners: new Map([['AC1', 'local'], ['AC2', 'local']]), designAcs: [{ id: 'AC1', layers: ['unit'] }, { id: 'AC2', layers: ['unit'] }], testRows: [{ ac: 'AC1–AC2', unit: 'x' }] }), []);
});

test('ticket-docs read ACs, the test table and planned files', () => {
  assert.deepEqual([...specAcs(SPEC)], [['AC01', 'local'], ['AC02', 'display'], ['AC03', 'not a bug (PO)']]);
  const rows = testRows({ specText: SPEC });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].unit, '`src/discount.test.js`: 10% over 100');
  assert.match(plannedText({ specText: SPEC }), /src\/discount\.js/);
  const plan = '## 0. Slices\n\n| Slice | AC |\n| --- | --- |\n| S1 | AC01 |\n\n## 1. Changes per AC\n\n`src/x.js`\n\n## 2. Tests per AC\n\n| AC | Unit / component | E2E | Visual | Real API |\n| --- | --- | --- | --- | --- |\n| AC01 | `x.test.js` | — | — | — |\n';
  assert.equal(testRows({ specText: SPEC, planText: plan })[0].unit, '`x.test.js`');
  assert.match(plannedText({ specText: SPEC, planText: plan }), /src\/x\.js/);
});

test('setDecision and addRow edit section 5 only', () => {
  const updated = setDecision(SPEC, { q: 'Q1', decision: 'round down | floor', source: 'user G1, 2026-01-02' });
  assert.match(updated, /\| Q1 \| AC01 \| rounding \| up \/ down \| down \| round down \\\| floor \| user G1, 2026-01-02 \| no \|/);
  assert.throws(() => setDecision(SPEC, { q: 'Q9', decision: 'x', source: 'y' }), /no row Q9/);
  assert.throws(() => setDecision('# x', { q: 'Q1', decision: 'x', source: 'y' }), /no "## 5\." section/);
  assert.throws(() => setDecision('## 5. Q\n\nnone\n', { q: 'Q1', decision: 'x', source: 'y' }), /has no table/);
  const added = addRow(SPEC, '| Q2 | AC02 | a | b | c | d | e | no |');
  assert.ok(added.indexOf('| Q2 |') > added.indexOf('| Q1 |') && added.indexOf('| Q2 |') < added.indexOf('## 6.'));
  assert.throws(() => addRow(SPEC, '| Q1 | dup |'), /already exists/);
  assert.throws(() => addRow(SPEC, 'not a row'), /full table row/);
});

test('CLIs: check-test-design and spec-decision', () => {
  const design = [
    { id: 'AC01', traits: ['business-rule'], layers: ['unit'], cases: ['10% off over 100'] },
    { id: 'AC02', traits: ['ui-change'], layers: ['component'], cases: ['server total shown'] },
  ];
  const project = makeProject({
    files: {
      'docs/tickets/PROJ-1/PROJ-1-spec.md': SPEC,
      '.delivery/proj-1/state.json': baseState(),
      '.delivery/proj-1/test-design.json': design,
    },
  });
  try {
    let result = runScript(project, 'check-test-design.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /TEST DESIGN OK \(2 AC\)/);

    project.write('.delivery/proj-1/test-design.json', [design[0]]);
    result = runScript(project, 'check-test-design.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /AC02: missing from test-design\.json/);

    result = runScript(project, 'check-test-design.mjs', ['--key', 'NOPE-1']);
    assert.equal(result.code, 2);
    assert.match(result.out, /Missing .*test-design\.json/);

    result = runScript(project, 'spec-decision.mjs', ['--key', 'PROJ-1', '--q', 'Q1', '--decision', 'down', '--source', 'user G1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /DECISION OK Q1 · spec \d+ chars \/ 8192 chars/);
    assert.match(project.read('docs/tickets/PROJ-1/PROJ-1-spec.md'), /\| down \| user G1 \|/);

    result = runScript(project, 'spec-decision.mjs', ['--key', 'PROJ-1', '--q', 'Q7', '--decision', 'x', '--source', 'y']);
    assert.equal(result.code, 1);
    assert.match(result.out, /DECISION RED: no row Q7/);
    assert.equal(runScript(project, 'spec-decision.mjs', ['--key', 'PROJ-1']).code, 2);
  } finally {
    project.cleanup();
  }
});
