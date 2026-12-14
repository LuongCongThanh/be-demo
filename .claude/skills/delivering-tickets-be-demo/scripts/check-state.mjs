// State contract check for one ticket. Run from the project root:
//   node <skill>/scripts/check-state.mjs --key PROJ-260 [--expect-phase ship]
import { parseArgs } from './lib/args.mjs';
import { capabilityOn, loadConfig } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState } from './lib/state-io.mjs';
import { PHASES } from './state-machine.mjs';

const SLICE_STATUSES = new Set(['todo', 'code', 'done']);
const DECISIONS = new Set(['wait', 'continue', 'wip-commit']);
const RESUME_PHASES = new Set(['spec', 'plan', 'code', 'test-real', 'verify', 'review']);
const DATE = /^\d{4}-\d{2}-\d{2}/;
// why: the state is committed (ADR 0005), so a token pasted into a note would be published with the ticket.
export const SECRET_PATTERNS = [
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /"(?:[A-Za-z]*_)?(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|token)"\s*:\s*"[^"]{8,}"/i,
  /\b(?:ghp|gho|github_pat|glpat|xox[abp])_[A-Za-z0-9_]{16,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export function sliceProblems(slices) {
  const problems = [];
  const ids = slices.map(slice => slice.id);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) problems.push(`duplicate slice id ${id}`);
  const known = new Set(ids);
  for (const slice of slices) {
    if (!SLICE_STATUSES.has(slice.status)) problems.push(`${slice.id}: status must be todo | code | done`);
    for (const dependency of slice.dependsOn ?? []) if (!known.has(dependency)) problems.push(`${slice.id}: dependsOn unknown slice ${dependency}`);
  }
  // why: Kahn's algorithm; slices left with incoming edges after it are in a cycle.
  const incoming = new Map(slices.map(slice => [slice.id, (slice.dependsOn ?? []).filter(id => known.has(id)).length]));
  const queue = [...incoming].filter(([, count]) => count === 0).map(([id]) => id);
  let visited = 0;
  while (queue.length) {
    const id = queue.shift();
    visited++;
    for (const slice of slices) {
      if ((slice.dependsOn ?? []).includes(id)) {
        incoming.set(slice.id, incoming.get(slice.id) - 1);
        if (incoming.get(slice.id) === 0) queue.push(slice.id);
      }
    }
  }
  if (visited < slices.length && !problems.some(problem => problem.startsWith('duplicate'))) problems.push('slices.dependsOn has a cycle');
  return problems;
}

export function stateProblems(state, { expectPhase, realApi = false } = {}) {
  const problems = [];
  if (!state.key) problems.push('key is missing');
  if (!PHASES.includes(state.phase)) problems.push(`phase must be one of ${PHASES.join(' | ')}`);
  if (state.phase === 'test-real' && !realApi) problems.push('phase test-real needs the real-api capability');
  if (state.type && !['story', 'bug'].includes(state.type)) problems.push('type must be story | bug');
  if (state.phase !== 'spec' && !(state.phase === 'blocked' && (state.blocked ?? []).every(item => item.resumePhase === 'spec'))) {
    for (const field of ['branch', 'next', 'mode']) if (!state[field]) problems.push(`${field} is required from plan onward`);
  }
  if (state.mode && !['lite', 'full'].includes(state.mode)) problems.push('mode must be lite | full');
  if (state.pushMode && !['one-commit', 'each'].includes(state.pushMode)) problems.push('pushMode must be one-commit | each');
  for (const gate of ['g1', 'g2']) {
    const value = state.gates?.[gate];
    if (value && !DATE.test(value)) problems.push(`gates.${gate} must be a date`);
  }

  const slices = state.slices ?? [];
  problems.push(...sliceProblems(slices));
  if (state.phase === 'code' && slices.length) {
    const current = slices.find(slice => slice.id === state.currentSlice);
    if (!current) problems.push(`currentSlice ${JSON.stringify(state.currentSlice)} is not a slice`);
    else {
      const done = new Set(slices.filter(slice => slice.status === 'done').map(slice => slice.id));
      const waiting = (current.dependsOn ?? []).filter(id => !done.has(id));
      if (waiting.length && current.status !== 'done') problems.push(`currentSlice ${current.id} waits for ${waiting.join(', ')}`);
    }
  }

  for (const [index, item] of (state.blocked ?? []).entries()) {
    const label = item.ac ?? `blocked[${index}]`;
    for (const field of ['ac', 'summary', 'since', 'request', 'recheck', 'decision', 'resumePhase']) {
      if (!item[field]) problems.push(`${label}: blocker needs ${field}`);
    }
    if (item.decision && !DECISIONS.has(item.decision)) problems.push(`${label}: decision must be wait | continue | wip-commit`);
    if (item.resumePhase && !RESUME_PHASES.has(item.resumePhase)) problems.push(`${label}: resumePhase ${item.resumePhase} is not resumable`);
  }
  if (state.phase === 'blocked' && !(state.blocked ?? []).length) problems.push('phase blocked needs at least one blocker');

  for (const [index, commit] of (state.commits ?? []).entries()) {
    if (!/^[0-9a-f]{7,40}$/.test(commit.sha ?? '')) problems.push(`commits[${index}].sha must be a git sha`);
  }
  const text = JSON.stringify(state);
  if (SECRET_PATTERNS.some(pattern => pattern.test(text))) problems.push('state holds a token-shaped value; remove it (the state is committed)');
  if (expectPhase && state.phase !== expectPhase) problems.push(`phase is ${state.phase}, expected ${expectPhase}`);
  return problems;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: check-state.mjs --key <KEY> [--expect-phase <phase>]');
  const { config } = loadConfig();
  const { file, state } = readState(config, args.key);
  if (!state) fail(`Missing ${file}`);
  const problems = stateProblems(state, { expectPhase: args['expect-phase'], realApi: capabilityOn(config, 'real-api') });
  for (const problem of problems) console.log(`FAIL state: ${problem}`);
  console.log(problems.length ? 'STATE RED' : `STATE OK (${state.phase})`);
  process.exit(problems.length ? 1 : 0);
}
