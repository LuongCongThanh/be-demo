// Atomic field writes to one ticket's state.json. Run from the project root:
//   node <skill>/scripts/set-state.mjs --key PROJ-260 --set next="S2: write the table test" --set slices.S1.status=done
//   node <skill>/scripts/set-state.mjs --key PROJ-260 --push devRecords='{"id":"ORD-8","date":"2026-10-21"}'
//   node <skill>/scripts/set-state.mjs --key PROJ-260 --restore-gate g1=2026-10-02 --evidence "spec section 5 Q4"
// A value is parsed as JSON when it parses, otherwise kept as a string. A path segment that is not a number selects the
// array item whose `id` (or `ac`) equals it: slices.S1.handoff, blocked.AC02.recheck.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from './lib/args.mjs';
import { capabilityOn, loadConfig } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState, writeJsonAtomic } from './lib/state-io.mjs';
import { stateProblems } from './check-state.mjs';

// why: these fields have their own writer that enforces guards (reference/state.md).
const OWNED = new Map([
  ['phase', 'transition-state.mjs --to'],
  ['gates', 'transition-state.mjs --gate (or --restore-gate here)'],
  ['lastTransition', 'transition-state.mjs'],
  ['transitions', 'transition-state.mjs'],
  ['sessions', 'start-run.mjs'],
]);

export function parseValue(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function parseAssignment(raw, op) {
  const equals = raw.indexOf('=');
  if (equals < 1) throw new Error(`bad --${op} ${raw}: expected <field.path>=<value>`);
  return { op, field: raw.slice(0, equals), value: parseValue(raw.slice(equals + 1)) };
}

function child(container, segment, create) {
  if (Array.isArray(container) && !/^\d+$/.test(segment)) {
    const index = container.findIndex(item => item?.id === segment || item?.ac === segment);
    if (index === -1) throw new Error(`no array item with id or ac ${segment}`);
    return index;
  }
  if (create && (container[segment] === undefined || container[segment] === null)) container[segment] = {};
  return segment;
}

export function applyOperation(state, { op, field, value }) {
  const segments = field.split('.');
  if (OWNED.has(segments[0])) throw new Error(`${segments[0]} is written by ${OWNED.get(segments[0])}`);
  let container = state;
  for (const segment of segments.slice(0, -1)) {
    const next = container[child(container, segment, true)];
    if (typeof next !== 'object' || next === null) throw new Error(`${field}: ${segment} is not an object or array`);
    container = next;
  }
  const last = child(container, segments.at(-1), false);
  if (op === 'set') container[last] = value;
  else {
    container[last] ??= [];
    if (!Array.isArray(container[last])) throw new Error(`${field} is not an array`);
    container[last].push(value);
  }
  return state;
}

// why: a rebuilt state.json loses gates the user approved earlier; restoring one needs the record that proves it.
export function restoreGate(state, { gate, date, evidence }) {
  if (!['g1', 'g2'].includes(gate)) throw new Error(`--restore-gate: gate must be g1 or g2, got ${gate}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error(`--restore-gate: date must be YYYY-MM-DD, got ${date}`);
  if (!evidence) throw new Error('--restore-gate needs --evidence "<where the approval is recorded>"');
  state.gates = { ...state.gates, [gate]: date };
  state.notes = { ...state.notes, [`${gate}Restored`]: `${date}: ${evidence}` };
  return state;
}

if (isMain(import.meta.url)) {
  let args;
  try {
    args = parseArgs(process.argv.slice(2), { repeated: ['set', 'push'] });
  } catch (error) {
    fail(error.message);
  }
  if (!args.key || (!args.set.length && !args.push.length && !args['restore-gate'])) {
    fail('Usage: set-state.mjs --key <KEY> (--set <field.path>=<value> | --push <field.path>=<value>)... [--restore-gate g1|g2=<YYYY-MM-DD> --evidence "<source>"]');
  }
  const { config } = loadConfig();
  const realApi = capabilityOn(config, 'real-api');
  const { file, state: original } = readState(config, args.key);
  if (!original) fail(`Missing ${file}`);
  const before = readFileSync(file, 'utf8');
  const wasGreen = stateProblems(original, { realApi }).length === 0;

  const done = [];
  let state = JSON.parse(before);
  try {
    for (const raw of args.set) {
      const operation = parseAssignment(raw, 'set');
      state = applyOperation(state, operation);
      done.push(`set ${operation.field}`);
    }
    for (const raw of args.push) {
      const operation = parseAssignment(raw, 'push');
      state = applyOperation(state, operation);
      done.push(`push ${operation.field}`);
    }
    if (args['restore-gate']) {
      const [gate, date] = args['restore-gate'].split('=');
      state = restoreGate(state, { gate, date, evidence: args.evidence });
      done.push(`restore gates.${gate}`);
    }
  } catch (error) {
    console.log(`SET RED: ${error.message}`);
    process.exit(1);
  }

  const problems = stateProblems(state, { realApi });
  // why: a write that breaks a state that was valid is refused, so the state never goes red because of this script.
  if (wasGreen && problems.length) {
    writeFileSync(file, before);
    for (const problem of problems) console.log(`FAIL state: ${problem}`);
    console.log('SET RED: refused, the write would break the state contract');
    process.exit(1);
  }
  writeJsonAtomic(file, state);
  console.log(`SET OK ${done.join(', ')}`);
}
