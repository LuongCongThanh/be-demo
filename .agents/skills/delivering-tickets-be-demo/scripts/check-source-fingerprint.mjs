// Protects saved source snapshots and mockups from unnoticed local changes. Run from the project root:
//   node <skill>/scripts/check-source-fingerprint.mjs --key PROJ-260 --update   # after phase 1 / respec saves an accepted version
//   node <skill>/scripts/check-source-fingerprint.mjs --key PROJ-260 --check
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { loadConfig, stateDir } from './lib/config.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState, writeJsonAtomic } from './lib/state-io.mjs';
import { buildManifest, compareManifest, isClean, sourceFiles } from './source-fingerprint.mjs';

export function fingerprint({ config, key, mode, cwd = process.cwd() }) {
  const { state } = readState(config, key, cwd);
  if (!state) return { fatal: `Missing state for ${key}` };
  const ticketRoot = stateDir(config, key);
  const manifestPath = path.join(cwd, ticketRoot, 'source-fingerprints.json');
  const current = buildManifest(sourceFiles({ state, ticketRoot, cwd }), cwd);
  if (mode === 'update') {
    const missing = Object.entries(current).filter(([, hash]) => hash === null).map(([file]) => file);
    if (missing.length) return { lines: missing.map(file => `FAIL fingerprint: declared snapshot missing ${file}`), ok: false };
    writeJsonAtomic(manifestPath, current);
    return { lines: [`FINGERPRINT UPDATED (${Object.keys(current).length} files)`], ok: true };
  }
  if (!existsSync(manifestPath)) return { lines: [`FINGERPRINT FAIL: no ${path.basename(manifestPath)}; run --update after saving sources`], ok: false };
  const comparison = compareManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), current);
  if (isClean(comparison)) return { lines: [`FINGERPRINT OK (${Object.keys(current).length} files)`], ok: true };
  const lines = Object.entries(comparison).flatMap(([kind, files]) => files.map(file => `FAIL fingerprint: ${kind} ${file}`));
  return { lines: [...lines, 'FINGERPRINT FAIL'], ok: false };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['update', 'check'] });
  if (!args.key || args.update === args.check) fail('Usage: check-source-fingerprint.mjs --key <KEY> (--update | --check)');
  const result = fingerprint({ config: loadConfig().config, key: args.key, mode: args.update ? 'update' : 'check' });
  if (result.fatal) fail(result.fatal);
  for (const line of result.lines) console.log(line);
  process.exit(result.ok ? 0 : 1);
}
