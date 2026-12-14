// sha256 manifest of a ticket's source snapshots and mockups, to detect local edits to them.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { posix } from './lib/config.mjs';

export const sha256 = content => createHash('sha256').update(content).digest('hex');

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// Declared snapshots (state.sources.*.snapshot) plus every file under <stateDir>/sources/mockups/.
export function sourceFiles({ state, ticketRoot, cwd = process.cwd() }) {
  const declared = Object.values(state.sources ?? {}).map(source => source?.snapshot).filter(Boolean).map(posix);
  const mockups = walk(path.join(cwd, ticketRoot, 'sources', 'mockups')).map(file => posix(path.relative(cwd, file)));
  return [...new Set([...declared, ...mockups])].sort();
}

export function buildManifest(files, cwd = process.cwd()) {
  const manifest = {};
  for (const file of files) {
    const full = path.join(cwd, file);
    manifest[file] = existsSync(full) ? sha256(readFileSync(full)) : null;
  }
  return manifest;
}

export function compareManifest(stored, current) {
  const result = { added: [], changed: [], removed: [], missing: [] };
  for (const [file, hash] of Object.entries(current)) {
    if (hash === null) result.missing.push(file);
    else if (!(file in stored)) result.added.push(file);
    else if (stored[file] !== hash) result.changed.push(file);
  }
  for (const file of Object.keys(stored)) if (!(file in current)) result.removed.push(file);
  return result;
}

export const isClean = comparison => Object.values(comparison).every(list => list.length === 0);
