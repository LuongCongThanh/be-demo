// Scope check for one ticket: every changed file (uncommitted, or since --since <ref>) must be planned (named in plan
// sections 0–1, or spec section 6 in lite mode), requested by the user (state.userRequested[].files), or ticket
// plumbing. Plans often abbreviate paths, so a file counts as planned when its path or basename appears there.
// Shared files (config sharedPaths) are listed separately: they need G1 approval. Run from the project root:
//   node <skill>/scripts/check-scope.mjs --key PROJ-260 [--since HEAD~1]
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { evidenceDir, isE2eFile, isTestFile, loadConfig, posix, stateDir, ticketDir } from './lib/config.mjs';
import { changedFiles } from './lib/git.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState } from './lib/state-io.mjs';
import { plannedText, readDoc } from './lib/ticket-docs.mjs';

const stem = file => path.posix.basename(file).replace(/(\.|_)(test|spec)(?=\.)/, '').replace(/^test_/, '').replace(/_test(?=\.)/, '').replace(/\.[^.]+$/, '');

export function classifyScope({ files, config, key, state, planned, userFiles = [] }) {
  const accepted = state?.acceptedPreexisting ?? [];
  const plumbingPrefixes = [`${ticketDir(config, key)}/`, `${stateDir(config, key)}/`, `${evidenceDir(config, key)}/`, `${config.paths.adr}/`, ...config.localePaths];
  const source = state?.sources?.ticket;
  const sourceFile = source && ['markdown', 'file'].includes(source.kind) && source.ref ? [source.ref] : [];
  const plumbingFiles = new Set([config.glossaryPath, config.paths.retroQueue, 'delivery.config.json', ...sourceFile].map(posix));
  const plannedNames = new Set(files.filter(file => planned.includes(file) || planned.includes(path.posix.basename(file))));
  const plannedStems = new Set([...plannedNames].map(stem));
  const result = { planned: [], requested: [], plumbing: [], shared: [], unplanned: [], skipped: [] };
  for (const raw of files) {
    const file = posix(raw);
    if (accepted.some(entry => (entry.endsWith('/') ? file.startsWith(entry) : file === entry))) {
      result.skipped.push(file);
      continue;
    }
    const isShared = config.sharedPaths.some(prefix => file.startsWith(prefix));
    if (plannedNames.has(raw)) result[isShared ? 'shared' : 'planned'].push(file);
    else if (userFiles.includes(file)) result.requested.push(file);
    else if (plumbingPrefixes.some(prefix => file.startsWith(prefix)) || plumbingFiles.has(file)
      || isE2eFile(config, file) || /(^|\/)(__snapshots__|[^/]*-snapshots)\//.test(file)
      || (isTestFile(config, file) && plannedStems.has(stem(file)))) result.plumbing.push(file);
    else if (isShared) result.shared.push(file);
    else result.unplanned.push(file);
  }
  return result;
}

// A shared file is red only when the plan does not name it.
export const scopeProblems = (result, planned) => [
  ...result.unplanned.map(file => `unplanned file ${file}: add it to its AC's plan row, or revert it`),
  ...result.shared.filter(file => !planned.includes(file) && !planned.includes(path.posix.basename(file))).map(file => `shared file ${file} is not in the plan (needs G1)`),
];

export function checkScope({ config, key, since, cwd = process.cwd() }) {
  const { state } = readState(config, key, cwd);
  const spec = readDoc(config, key, 'spec', cwd);
  if (!spec.text) return { fatal: `Missing ${spec.file}` };
  const plan = readDoc(config, key, 'plan', cwd);
  const planned = plannedText({ specText: spec.text, planText: plan.text });
  const userFiles = (state?.userRequested ?? []).flatMap(item => item.files ?? []).map(posix);
  const files = changedFiles({ since: since ?? state?.sinceRef ?? undefined, cwd });
  const result = classifyScope({ files, config, key, state, planned, userFiles });
  return { result, problems: scopeProblems(result, planned) };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) fail('Usage: check-scope.mjs --key <KEY> [--since <ref>]');
  const outcome = checkScope({ config: loadConfig().config, key: args.key, since: args.since });
  if (outcome.fatal) fail(outcome.fatal);
  const { result, problems } = outcome;
  for (const file of result.shared) console.log(`SHARED ${file}`);
  for (const problem of problems) console.log(`FAIL scope: ${problem}`);
  const counts = ['planned', 'requested', 'plumbing', 'shared', 'skipped'].map(name => `${name} ${result[name].length}`).join(' · ');
  console.log(problems.length ? `SCOPE RED (${counts})` : `SCOPE OK (${counts})`);
  process.exit(problems.length ? 1 : 0);
}
