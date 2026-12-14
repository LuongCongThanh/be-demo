// Compares the live API contract, scoped to the ticket's endpoints, with the version saved for the ticket.
//   node <skill>/capabilities/api-contract/scripts/check-contract.mjs --key PROJ-260 [--source <file|url>] [--pattern '<regex>'] [--accept]
// Source / pattern: the arguments, else state.sources.apiContract, else capabilities.api-contract.source.
// --accept saves the scoped contract as .delivery/<key>/sources/api-contract.json and records it in state.sources.apiContract
// (phase 1, or respec once the user agreed the change); without it the script only compares: CONTRACT SAME / CHANGED.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, posix, stateDir } from '../../../scripts/lib/config.mjs';
import { isMain } from '../../../scripts/lib/main.mjs';
import { readState, writeJsonAtomic } from '../../../scripts/lib/state-io.mjs';
import { contractDiff, scopedContract } from './contract.mjs';

export async function readSource(source, { cwd, fetchImpl = fetch, headers = {} }) {
  if (/^https?:\/\//.test(source)) {
    const response = await fetchImpl(source, { headers: { Accept: 'application/json', ...headers } });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${source}`);
    return JSON.parse(await response.text());
  }
  const file = path.resolve(cwd, source);
  if (!existsSync(file)) throw new Error(`no contract file ${source}`);
  if (!/\.json$/i.test(file)) throw new Error(`${source}: only JSON contracts are read; convert YAML first (the project's tool)`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

export async function checkContract({ config, key, source, pattern, accept = false, cwd = process.cwd(), fetchImpl, now = () => new Date().toISOString() }) {
  const { file: stateFile, state } = readState(config, key, cwd);
  if (!state) return { code: 2, lines: [`Missing state for ${key}`] };
  const saved = state.sources?.apiContract ?? {};
  const options = config.capabilities?.['api-contract'] ?? {};
  const from = source ?? saved.source ?? options.source;
  const scope = pattern ?? saved.pattern;
  if (!from || !scope) return { code: 2, lines: ['needs --source (or capabilities.api-contract.source) and --pattern the first time'] };

  const current = scopedContract(await readSource(from, { cwd, fetchImpl, headers: options.headers }), scope);
  const head = `scoped ${current.sha} (${current.pathCount} paths · ${current.schemaCount} schemas)`;
  if (current.pathCount === 0) return { code: 1, lines: [`CONTRACT RED: no path matches ${scope} in ${from}`] };

  const snapshotRel = posix(path.join(stateDir(config, key), 'sources', 'api-contract.json'));
  const snapshotFile = path.join(cwd, snapshotRel);
  const lines = [];
  let code = 0;
  if (saved.scopedSha256 && existsSync(snapshotFile)) {
    const diff = contractDiff(JSON.parse(readFileSync(snapshotFile, 'utf8')), current.contract);
    if (diff.length === 0) lines.push(`CONTRACT SAME ${head}`);
    else {
      lines.push(`CONTRACT CHANGED ${saved.scopedSha256} -> ${current.sha} (${diff.length} fields)`, ...diff.slice(0, 40).map(line => `  ${line}`));
      if (diff.length > 40) lines.push(`  … ${diff.length - 40} more`);
      code = accept ? 0 : 1;
    }
  } else lines.push(`CONTRACT NEW ${head}`);

  if (accept) {
    writeJsonAtomic(snapshotFile, current.contract);
    const sources = { ...state.sources, apiContract: { source: from, pattern: scope, scopedSha256: current.sha, version: current.sha, snapshot: snapshotRel, fetchedAt: now() } };
    writeJsonAtomic(stateFile, { ...state, sources });
    lines.push(`ACCEPTED ${current.sha}: snapshot ${snapshotRel}; run check-source-fingerprint.mjs --key ${key} --update`);
  } else if (!saved.scopedSha256) {
    code = 1;
    lines.push('not saved yet: run again with --accept once the user agrees this is the contract the ticket builds on');
  }
  return { code, lines };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['accept'] });
  let result;
  if (!args.key) result = { code: 2, lines: ['Usage: check-contract.mjs --key <KEY> [--source <file|url>] [--pattern <regex>] [--accept]'] };
  else {
    try {
      result = await checkContract({ config: loadConfig().config, key: args.key, source: args.source, pattern: args.pattern, accept: args.accept === true });
    } catch (error) {
      result = { code: 2, lines: [`CONTRACT RED: ${error.message}`] };
    }
  }
  for (const line of result.lines) (result.code === 2 ? console.error : console.log)(line);
  process.exit(result.code);
}
