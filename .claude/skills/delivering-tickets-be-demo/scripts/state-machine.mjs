// The phase graph and its guards. test-real exists only when the real-api capability is on.
export const PHASES = ['spec', 'plan', 'g1', 'code', 'test-real', 'verify', 'review', 'g2', 'ship', 'done', 'respec', 'blocked'];

export const TRANSITIONS = new Map([
  ['spec', ['plan', 'blocked', 'respec']],
  ['plan', ['g1', 'blocked', 'respec']],
  ['g1', ['plan', 'code', 'blocked', 'respec']],
  ['code', ['test-real', 'verify', 'blocked', 'respec']],
  ['test-real', ['code', 'verify', 'blocked', 'respec']],
  ['verify', ['code', 'review', 'blocked', 'respec']],
  ['review', ['code', 'g2', 'blocked', 'respec']],
  ['g2', ['review', 'ship', 'respec']],
  ['ship', ['done', 'respec']],
  ['done', ['respec']],
  ['respec', ['plan', 'g1', 'code', 'test-real', 'verify', 'review', 'blocked', 'ship', 'done']],
  ['blocked', ['blocked', 'spec', 'plan', 'code', 'test-real', 'verify', 'review', 'respec']],
].map(([from, targets]) => [from, new Set(targets)]));

const PHASE_FILES = {
  plan: 'phases/2-plan.md',
  g1: 'phases/2-plan.md',
  code: 'phases/3-code.md',
  'test-real': 'capabilities/real-api/PHASE.md',
  verify: 'phases/4-verify.md',
  review: 'phases/5-review.md',
  g2: 'phases/5-review.md',
  ship: 'phases/6-ship.md',
  done: 'phases/7-done.md',
  respec: 'phases/respec.md',
};

// why: naming the one file to read keeps agents from reading every phase file into context at once.
export function phaseFile(state) {
  if (state.phase === 'spec') return state.type === 'bug' ? 'phases/1-bug.md' : 'phases/1-spec.md';
  return PHASE_FILES[state.phase] ?? null;
}

export function transitionProblems(state, to, { realApi = false } = {}) {
  const from = state.phase;
  const problems = [];
  if (!PHASES.includes(from)) problems.push(`unknown source phase ${JSON.stringify(from)}`);
  if (!PHASES.includes(to)) problems.push(`unknown target phase ${JSON.stringify(to)}`);
  if (problems.length) return problems;

  const commits = state.commits ?? [];
  const wipToReview = to === 'review' && ['test-real', 'verify', 'blocked'].includes(from) && commits.some(commit => /wip/i.test(commit.note ?? ''));
  // why: a bug whose every line is fixed elsewhere or not a bug ships its docs only (phases/1-bug.md step 4).
  const noCodeBug = from === 'g1' && to === 'g2' && state.type === 'bug' && !(state.slices ?? []).length;
  if (!TRANSITIONS.get(from).has(to) && !wipToReview && !noCodeBug) problems.push(`transition ${from} -> ${to} is not allowed`);

  if (to === 'test-real' && !realApi) problems.push('test-real needs the real-api capability');
  if (from === 'code' && to === 'verify' && realApi) problems.push('code -> verify skips test-real while real-api is on');
  if (noCodeBug && !state.gates?.g1) problems.push('g1 -> g2 requires gates.g1');
  if (from === 'g1' && to === 'code' && !state.gates?.g1) problems.push('g1 -> code requires gates.g1');
  if (from === 'g2' && to === 'ship' && !state.gates?.g2) problems.push('g2 -> ship requires gates.g2');
  if (from === 'code' && ['test-real', 'verify'].includes(to) && (state.slices ?? []).some(slice => slice.status !== 'done')) {
    problems.push(`code -> ${to} requires every slice to be done`);
  }
  if (from === 'ship' && to === 'done' && !commits.length) problems.push('ship -> done requires a ticket commit');
  if (from === 'respec' && to === 'done') {
    if (state.respecFrom !== 'done') problems.push('respec -> done requires respecFrom done');
    if ((state.delta?.acs ?? []).length) problems.push('respec -> done requires an empty delta');
  }
  if (from === 'respec' && to === 'ship') {
    if (state.respecFrom !== 'ship') problems.push('respec -> ship requires respecFrom ship');
    if (commits.length) problems.push('respec -> ship requires no ticket commit yet');
    if ((state.delta?.acs ?? []).length) problems.push('respec -> ship requires an empty delta');
    if (!state.gates?.g2) problems.push('respec -> ship requires gates.g2');
  }
  if (from === 'blocked' && to !== 'blocked' && to !== 'respec' && !wipToReview) {
    const resumePhases = new Set((state.blocked ?? []).map(item => item.resumePhase));
    if (!resumePhases.has(to)) problems.push(`blocked -> ${to} requires a blocker with resumePhase ${to}`);
  }
  return problems;
}
