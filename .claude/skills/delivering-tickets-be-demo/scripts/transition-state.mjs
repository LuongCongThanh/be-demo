// Validates and atomically records one phase transition. Run from the project root:
//   node <skill>/scripts/transition-state.mjs --key PROJ-260 --to code --gate g1 --next "start S1" --reason "G1 approved"
//   node <skill>/scripts/transition-state.mjs --key PROJ-260 --to verify --resolve-blocker AC02 --next "re-run TC-02" --reason "blocker fixed"
import { parseArgs } from './lib/args.mjs';
import { detectAgent, sessionId } from './lib/agent.mjs';
import { capabilityOn, loadConfig } from './lib/config.mjs';
import { fail, isMain, SKILL_ROOT } from './lib/main.mjs';
import { markSession, readState, writeJsonAtomic } from './lib/state-io.mjs';
import { phaseFile, transitionProblems } from './state-machine.mjs';

export function planTransition(state, { to, next, reason, gate, resolveBlocker, realApi = false, at, today, session }) {
  const working = gate ? { ...state, gates: { ...state.gates, [gate]: today } } : state;
  const problems = transitionProblems(working, to, { realApi });
  const blockers = state.blocked ?? [];
  const resolved = resolveBlocker ? blockers.find(item => item.ac === resolveBlocker) : undefined;
  const remaining = resolveBlocker ? blockers.filter(item => item.ac !== resolveBlocker) : blockers;
  if (resolveBlocker && state.phase !== 'blocked') problems.push('--resolve-blocker is valid only from blocked');
  if (resolveBlocker && !resolved) problems.push(`no blocker found for ${resolveBlocker}`);
  if (resolved && remaining.length === 0 && resolved.resumePhase !== to) problems.push(`${resolveBlocker} resumes ${resolved.resumePhase}, not ${to}`);
  if (resolved && remaining.length > 0 && to !== 'blocked') problems.push('other blockers remain; target must stay blocked');
  if (problems.length) return { problems };

  const from = state.phase;
  const updated = {
    ...markSession(working, session ?? {}, at),
    phase: to,
    next,
    blocked: remaining,
    // why: a delta left after its commit would make the next delta loop start from stale ACs and files.
    ...(from === 'ship' && to === 'done' ? { delta: null, respecFrom: null } : {}),
    lastTransition: { from, to, at, reason },
    transitions: [...(state.transitions ?? []), { from, to, at }],
  };
  return { problems: [], updated, from };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key || !args.to || !args.next || !args.reason || (args.gate && !['g1', 'g2'].includes(args.gate))) {
    fail('Usage: transition-state.mjs --key <KEY> --to <phase> --next <action> --reason <reason> [--gate g1|g2] [--resolve-blocker <AC>]');
  }
  const { config } = loadConfig();
  const { file, state } = readState(config, args.key);
  if (!state) fail(`Missing ${file}`);
  const at = new Date().toISOString();
  const result = planTransition(state, {
    to: args.to,
    next: args.next,
    reason: args.reason,
    gate: args.gate,
    resolveBlocker: args['resolve-blocker'],
    realApi: capabilityOn(config, 'real-api'),
    at,
    today: at.slice(0, 10),
    session: { id: sessionId(), agent: detectAgent() },
  });
  if (result.problems.length) {
    for (const problem of result.problems) console.log(`FAIL transition: ${problem}`);
    console.log('TRANSITION RED');
    process.exit(1);
  }
  writeJsonAtomic(file, result.updated);
  console.log(`TRANSITION OK ${result.from} -> ${args.to}: ${args.reason}`);
  const next = phaseFile(result.updated);
  // why: g2 reuses the review file the session already holds; re-reading it only re-sends the same text.
  if (next && next !== phaseFile(state)) console.log(`READ ${SKILL_ROOT.split('\\').join('/')}/${next}`);
}
