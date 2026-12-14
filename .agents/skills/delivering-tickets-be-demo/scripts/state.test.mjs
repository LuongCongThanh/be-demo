import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sliceProblems, stateProblems } from './check-state.mjs';
import { baseState, makeProject, runScript } from './lib/test-helpers.mjs';
import { applyOperation, parseAssignment, parseValue, restoreGate } from './set-state.mjs';
import { PHASES, phaseFile, TRANSITIONS, transitionProblems } from './state-machine.mjs';
import { planTransition } from './transition-state.mjs';

test('every phase has a transition row and only known targets', () => {
  for (const phase of PHASES) assert.ok(TRANSITIONS.has(phase), phase);
  for (const targets of TRANSITIONS.values()) for (const target of targets) assert.ok(PHASES.includes(target), target);
});

test('phaseFile names one file per phase', () => {
  assert.equal(phaseFile({ phase: 'spec', type: 'story' }), 'phases/1-spec.md');
  assert.equal(phaseFile({ phase: 'spec', type: 'bug' }), 'phases/1-bug.md');
  assert.equal(phaseFile({ phase: 'g2' }), 'phases/5-review.md');
  assert.equal(phaseFile({ phase: 'test-real' }), 'capabilities/real-api/PHASE.md');
  assert.equal(phaseFile({ phase: 'blocked' }), null);
});

test.describe('transitionProblems', () => {
  const cases = [
    ['plan -> g1 is allowed', { phase: 'plan' }, 'g1', {}, []],
    ['skipping a phase is refused', { phase: 'plan' }, 'code', {}, ['transition plan -> code is not allowed']],
    ['unknown phases are refused', { phase: 'nope' }, 'g1', {}, ['unknown source phase "nope"']],
    ['g1 -> code needs the gate', { phase: 'g1' }, 'code', {}, ['g1 -> code requires gates.g1']],
    ['g1 -> code with the gate', { phase: 'g1', gates: { g1: '2026-01-01' } }, 'code', {}, []],
    ['g2 -> ship needs the gate', { phase: 'g2' }, 'ship', {}, ['g2 -> ship requires gates.g2']],
    ['code -> verify needs done slices', { phase: 'code', slices: [{ id: 'S1', status: 'code' }] }, 'verify', {}, ['code -> verify requires every slice to be done']],
    ['code -> verify with done slices', { phase: 'code', slices: [{ id: 'S1', status: 'done' }] }, 'verify', {}, []],
    ['test-real needs real-api', { phase: 'code' }, 'test-real', {}, ['test-real needs the real-api capability']],
    ['code -> verify is refused while real-api is on', { phase: 'code' }, 'verify', { realApi: true }, ['code -> verify skips test-real while real-api is on']],
    ['code -> test-real with real-api', { phase: 'code' }, 'test-real', { realApi: true }, []],
    ['ship -> done needs a commit', { phase: 'ship' }, 'done', {}, ['ship -> done requires a ticket commit']],
    ['ship -> done with a commit', { phase: 'ship', commits: [{ sha: 'abc1234' }] }, 'done', {}, []],
    ['bug with no slices may skip to g2', { phase: 'g1', type: 'bug', gates: { g1: '2026-01-01' } }, 'g2', {}, []],
    ['story may not skip to g2', { phase: 'g1', type: 'story' }, 'g2', {}, ['transition g1 -> g2 is not allowed']],
    ['respec -> done needs respecFrom done', { phase: 'respec', respecFrom: 'code' }, 'done', {}, ['respec -> done requires respecFrom done']],
    ['respec -> done with a delta is refused', { phase: 'respec', respecFrom: 'done', delta: { acs: ['AC1'] } }, 'done', {}, ['respec -> done requires an empty delta']],
    ['respec -> ship rules', { phase: 'respec', respecFrom: 'code', commits: [{ sha: 'abc1234' }], delta: { acs: ['AC1'] } }, 'ship', {}, [
      'respec -> ship requires respecFrom ship', 'respec -> ship requires no ticket commit yet', 'respec -> ship requires an empty delta', 'respec -> ship requires gates.g2']],
    ['blocked resumes only a blocker phase', { phase: 'blocked', blocked: [{ resumePhase: 'code' }] }, 'review', {}, ['blocked -> review requires a blocker with resumePhase review']],
    ['blocked -> resume phase', { phase: 'blocked', blocked: [{ resumePhase: 'code' }] }, 'code', {}, []],
    ['WIP commit lets blocked go to review', { phase: 'blocked', blocked: [{ resumePhase: 'code' }], commits: [{ sha: 'abc1234', note: 'WIP' }] }, 'review', {}, []],
  ];
  for (const [name, state, to, options, expected] of cases) test(name, () => assert.deepEqual(transitionProblems(state, to, options), expected));
});

test('sliceProblems finds duplicates, unknown dependencies, bad status and cycles', () => {
  assert.deepEqual(sliceProblems([{ id: 'S1', status: 'todo' }, { id: 'S2', status: 'done', dependsOn: ['S1'] }]), []);
  assert.deepEqual(sliceProblems([{ id: 'S1', status: 'todo' }, { id: 'S1', status: 'todo' }]), ['duplicate slice id S1']);
  assert.deepEqual(sliceProblems([{ id: 'S1', status: 'bad', dependsOn: ['S9'] }]), ['S1: status must be todo | code | done', 'S1: dependsOn unknown slice S9']);
  assert.deepEqual(sliceProblems([{ id: 'S1', status: 'todo', dependsOn: ['S2'] }, { id: 'S2', status: 'todo', dependsOn: ['S1'] }]), ['slices.dependsOn has a cycle']);
});

test('stateProblems checks the contract', () => {
  assert.deepEqual(stateProblems(baseState()), []);
  assert.deepEqual(stateProblems({ key: 'K', phase: 'spec' }), []);
  assert.ok(stateProblems(baseState({ branch: '' })).includes('branch is required from plan onward'));
  assert.ok(stateProblems(baseState({ mode: 'huge' })).includes('mode must be lite | full'));
  assert.ok(stateProblems(baseState({ pushMode: 'x' })).includes('pushMode must be one-commit | each'));
  assert.ok(stateProblems(baseState({ type: 'epic' })).includes('type must be story | bug'));
  assert.ok(stateProblems(baseState({ gates: { g1: 'yes' } })).includes('gates.g1 must be a date'));
  assert.ok(stateProblems(baseState({ phase: 'test-real' })).includes('phase test-real needs the real-api capability'));
  assert.deepEqual(stateProblems(baseState({ phase: 'test-real' }), { realApi: true }), []);
  assert.ok(stateProblems(baseState(), { expectPhase: 'ship' }).includes('phase is plan, expected ship'));
  assert.ok(stateProblems(baseState({ commits: [{ sha: 'zz' }] })).includes('commits[0].sha must be a git sha'));
  assert.ok(stateProblems(baseState({ notes: { a: 'token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U' } }))
    .includes('state holds a token-shaped value; remove it (the state is committed)'));
  assert.ok(stateProblems(baseState({ phase: 'blocked', blocked: [] })).includes('phase blocked needs at least one blocker'));
});

test('stateProblems checks blockers and the current slice', () => {
  const incomplete = stateProblems(baseState({ blocked: [{ ac: 'AC1', decision: 'maybe', resumePhase: 'ship' }] }));
  assert.ok(incomplete.includes('AC1: blocker needs summary'));
  assert.ok(incomplete.includes('AC1: decision must be wait | continue | wip-commit'));
  assert.ok(incomplete.includes('AC1: resumePhase ship is not resumable'));
  const slices = [{ id: 'S1', status: 'todo' }, { id: 'S2', status: 'todo', dependsOn: ['S1'] }];
  assert.ok(stateProblems(baseState({ phase: 'code', slices, currentSlice: 'S2' })).includes('currentSlice S2 waits for S1'));
  assert.ok(stateProblems(baseState({ phase: 'code', slices, currentSlice: 'S9' })).includes('currentSlice "S9" is not a slice'));
  assert.deepEqual(stateProblems(baseState({ phase: 'code', slices, currentSlice: 'S1' })), []);
  const specBlocker = { ac: 'AC1', summary: 's', since: '2026-01-01', request: 'r', recheck: 'c', decision: 'wait', resumePhase: 'spec' };
  assert.deepEqual(stateProblems({ key: 'K', phase: 'blocked', blocked: [specBlocker] }), []);
});

test('set-state operations', () => {
  assert.equal(parseValue('3'), 3);
  assert.deepEqual(parseValue('{"a":1}'), { a: 1 });
  assert.equal(parseValue('plain text'), 'plain text');
  assert.deepEqual(parseAssignment('a.b=1', 'set'), { op: 'set', field: 'a.b', value: 1 });
  assert.throws(() => parseAssignment('=1', 'set'), /expected <field.path>=<value>/);
  const state = baseState({ slices: [{ id: 'S1', status: 'todo' }], blocked: [{ ac: 'AC2', recheck: 'x' }] });
  applyOperation(state, { op: 'set', field: 'slices.S1.status', value: 'done' });
  applyOperation(state, { op: 'set', field: 'blocked.AC2.recheck', value: 'y' });
  applyOperation(state, { op: 'set', field: 'notes.Q1', value: 'why' });
  applyOperation(state, { op: 'push', field: 'devRecords', value: { id: 'R1' } });
  applyOperation(state, { op: 'set', field: 'slices.0.handoff', value: { exports: [] } });
  assert.equal(state.slices[0].status, 'done');
  assert.deepEqual(state.slices[0].handoff, { exports: [] });
  assert.equal(state.blocked[0].recheck, 'y');
  assert.equal(state.notes.Q1, 'why');
  assert.deepEqual(state.devRecords, [{ id: 'R1' }]);
  assert.throws(() => applyOperation(state, { op: 'set', field: 'phase', value: 'done' }), /transition-state/);
  assert.throws(() => applyOperation(state, { op: 'set', field: 'slices.S9.status', value: 'x' }), /no array item/);
  assert.throws(() => applyOperation(state, { op: 'push', field: 'next', value: 'x' }), /not an array/);
  assert.throws(() => applyOperation(state, { op: 'set', field: 'next.deep', value: 'x' }), /not an object/);
});

test('restoreGate needs a valid gate, date and evidence', () => {
  const state = restoreGate(baseState(), { gate: 'g1', date: '2026-02-03', evidence: 'spec Q4' });
  assert.equal(state.gates.g1, '2026-02-03');
  assert.equal(state.notes.g1Restored, '2026-02-03: spec Q4');
  assert.throws(() => restoreGate(baseState(), { gate: 'g3', date: '2026-02-03', evidence: 'x' }), /g1 or g2/);
  assert.throws(() => restoreGate(baseState(), { gate: 'g1', date: 'today', evidence: 'x' }), /YYYY-MM-DD/);
  assert.throws(() => restoreGate(baseState(), { gate: 'g1', date: '2026-02-03' }), /--evidence/);
});

test('planTransition records the move, the gate, the session and resolved blockers', () => {
  const at = '2026-03-01T00:00:00.000Z';
  const result = planTransition(baseState({ phase: 'g1' }), { to: 'code', next: 'S1', reason: 'G1 approved', gate: 'g1', at, today: '2026-03-01', session: { id: 's1', agent: 'claude' } });
  assert.deepEqual(result.problems, []);
  assert.equal(result.updated.phase, 'code');
  assert.equal(result.updated.gates.g1, '2026-03-01');
  assert.deepEqual(result.updated.lastTransition, { from: 'g1', to: 'code', at, reason: 'G1 approved' });
  assert.deepEqual(result.updated.sessions, [{ id: 's1', agent: 'claude', since: at }]);

  const shipped = planTransition(baseState({ phase: 'ship', commits: [{ sha: 'abc1234' }], delta: { acs: ['AC1'] }, respecFrom: 'done' }), { to: 'done', next: 'retro', reason: 'committed', at });
  assert.equal(shipped.updated.delta, null);
  assert.equal(shipped.updated.respecFrom, null);

  const blocker = { ac: 'AC2', summary: 's', since: 'd', request: 'r', recheck: 'c', decision: 'wait', resumePhase: 'code' };
  const other = { ...blocker, ac: 'AC3' };
  assert.deepEqual(planTransition(baseState({ phase: 'blocked', blocked: [blocker] }), { to: 'code', next: 'n', reason: 'r', resolveBlocker: 'AC2', at }).updated.blocked, []);
  assert.deepEqual(planTransition(baseState({ phase: 'blocked', blocked: [blocker, other] }), { to: 'code', next: 'n', reason: 'r', resolveBlocker: 'AC2', at }).problems, ['other blockers remain; target must stay blocked']);
  assert.deepEqual(planTransition(baseState({ phase: 'blocked', blocked: [blocker] }), { to: 'review', next: 'n', reason: 'r', resolveBlocker: 'AC2', at }).problems, [
    'blocked -> review requires a blocker with resumePhase review', 'AC2 resumes code, not review']);
  assert.deepEqual(planTransition(baseState({ phase: 'code', slices: [] }), { to: 'blocked', next: 'n', reason: 'r', resolveBlocker: 'AC9', at }).problems, [
    '--resolve-blocker is valid only from blocked', 'no blocker found for AC9']);
});

test('CLIs: transition-state, set-state and check-state on a project', () => {
  const project = makeProject({ files: { '.delivery/proj-1/state.json': baseState() } });
  try {
    let result = runScript(project, 'check-state.mjs', ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /STATE OK \(plan\)/);

    result = runScript(project, 'transition-state.mjs', ['--key', 'PROJ-1', '--to', 'code', '--next', 'x', '--reason', 'skip']);
    assert.equal(result.code, 1);
    assert.match(result.out, /TRANSITION RED/);

    result = runScript(project, 'transition-state.mjs', ['--key', 'PROJ-1', '--to', 'g1', '--next', 'present G1', '--reason', 'plan done'], { env: { DT_SESSION_ID: 'sess-1', DT_AGENT: 'codex' } });
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /TRANSITION OK plan -> g1/);
    assert.deepEqual(project.json('.delivery/proj-1/state.json').sessions, [{ id: 'sess-1', agent: 'codex', since: project.json('.delivery/proj-1/state.json').sessions[0].since }]);

    result = runScript(project, 'transition-state.mjs', ['--key', 'PROJ-1', '--to', 'code', '--gate', 'g1', '--next', 'start S1', '--reason', 'G1 approved']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /READ .*phases\/3-code\.md/);

    result = runScript(project, 'set-state.mjs', ['--key', 'PROJ-1', '--set', 'next=do S1', '--push', 'userRequested={"request":"x"}']);
    assert.equal(result.code, 0, result.out);
    assert.equal(project.json('.delivery/proj-1/state.json').next, 'do S1');

    result = runScript(project, 'set-state.mjs', ['--key', 'PROJ-1', '--set', 'mode=huge']);
    assert.equal(result.code, 1);
    assert.match(result.out, /SET RED: refused/);
    assert.equal(project.json('.delivery/proj-1/state.json').mode, 'lite');

    result = runScript(project, 'set-state.mjs', ['--key', 'PROJ-1', '--set', 'phase=done']);
    assert.equal(result.code, 1);
    assert.match(result.out, /SET RED: phase is written by transition-state/);

    result = runScript(project, 'set-state.mjs', ['--key', 'PROJ-1', '--restore-gate', 'g2=2026-04-01', '--evidence', 'report line 3']);
    assert.equal(result.code, 0, result.out);
    assert.equal(project.json('.delivery/proj-1/state.json').gates.g2, '2026-04-01');

    assert.equal(runScript(project, 'check-state.mjs', ['--key', 'PROJ-1', '--expect-phase', 'ship']).code, 1);
    assert.equal(runScript(project, 'check-state.mjs', []).code, 2);
    assert.equal(runScript(project, 'check-state.mjs', ['--key', 'NOPE-1']).code, 2);
    assert.equal(runScript(project, 'set-state.mjs', ['--key', 'PROJ-1']).code, 2);
    assert.equal(runScript(project, 'transition-state.mjs', ['--key', 'PROJ-1']).code, 2);
  } finally {
    project.cleanup();
  }
});
