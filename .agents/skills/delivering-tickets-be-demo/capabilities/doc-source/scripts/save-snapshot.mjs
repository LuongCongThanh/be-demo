// Saves the text of a linked document (read through an MCP tool or given by the user) as the ticket's snapshot,
// and records it in state.sources.<name>. Run again with a newer read to see whether the document changed.
//   node <skill>/capabilities/doc-source/scripts/save-snapshot.mjs --key PROJ-260 --name spec --kind confluence \
//     --from <file with the document text> --version <doc version> [--url <link>] [--check]
// --check compares only: SNAPSHOT SAME / CHANGED (with the changed lines), nothing written.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, posix, stateDir } from '../../../scripts/lib/config.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';
import { readState, writeJsonAtomic } from '../../../scripts/lib/state-io.mjs';
import { sha256 } from '../../../scripts/source-fingerprint.mjs';

const normalise = text => text.replaceAll('\r\n', '\n').replaceAll(/[ \t]+$/gm, '').trim() + '\n';

// Lines only in the old text (-) and only in the new one (+), in order; enough to show the user what moved.
export function lineDiff(before, after, max = 40) {
  const onlyIn = (from, other) => {
    const left = new Map();
    for (const line of other) left.set(line, (left.get(line) ?? 0) + 1);
    return from.filter(line => {
      if (!line.trim()) return false;
      if ((left.get(line) ?? 0) === 0) return true;
      left.set(line, left.get(line) - 1);
      return false;
    });
  };
  const a = before.split('\n');
  const b = after.split('\n');
  const lines = [...onlyIn(a, b).map(line => `- ${line}`), ...onlyIn(b, a).map(line => `+ ${line}`)];
  return { count: lines.length, lines: lines.slice(0, max) };
}

export function saveSnapshot({ config, key, name, kind, from, version, url, check = false, cwd = process.cwd(), now = () => new Date().toISOString() }) {
  if (!/^[a-z][\w-]*$/i.test(name ?? '')) return { code: 2, lines: ['--name must be a word (spec, design, api-doc, …)'] };
  const { file: stateFile, state } = readState(config, key, cwd);
  if (!state) return { code: 2, lines: [`Missing state for ${key}`] };
  const input = path.resolve(cwd, from ?? '');
  if (!from || !existsSync(input)) return { code: 2, lines: [`--from: no file ${from ?? ''}`] };
  const text = normalise(readFileSync(input, 'utf8'));
  const saved = state.sources?.[name];
  const snapshotRel = saved?.snapshot ?? posix(path.join(stateDir(config, key), 'sources', `${name}.md`));
  const snapshotFile = path.join(cwd, snapshotRel);
  const lines = [];
  let changed = true;
  if (existsSync(snapshotFile)) {
    const diff = lineDiff(normalise(readFileSync(snapshotFile, 'utf8')), text);
    changed = diff.count > 0;
    if (changed) lines.push(`SNAPSHOT CHANGED ${name} ${saved?.version ?? '?'} -> ${version ?? '?'} (${diff.count} lines)`, ...diff.lines.map(line => `  ${line}`));
    else lines.push(`SNAPSHOT SAME ${name} (${saved?.version ?? version ?? 'no version'})`);
  } else lines.push(`SNAPSHOT NEW ${name}`);
  if (check) return { code: changed ? 1 : 0, lines };

  mkdirSync(path.dirname(snapshotFile), { recursive: true });
  writeFileSync(snapshotFile, text);
  const entry = { ...saved, kind: kind ?? saved?.kind ?? 'file', url: url ?? saved?.url, version: version ?? saved?.version ?? sha256(text).slice(0, 12), snapshot: snapshotRel, sha256: sha256(text), fetchedAt: now() };
  writeJsonAtomic(stateFile, { ...state, sources: { ...state.sources, [name]: entry } });
  lines.push(`SAVED ${snapshotRel} (version ${entry.version}); run check-source-fingerprint.mjs --key ${key} --update`);
  return { code: 0, lines };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['check'] });
  if (!args.key || !args.name || !args.from) fail('Usage: save-snapshot.mjs --key <KEY> --name <name> --from <file> [--kind k] [--version v] [--url u] [--check]');
  const { code, lines } = saveSnapshot({ config: loadConfig().config, key: args.key, name: args.name, kind: args.kind, from: args.from, version: args.version, url: args.url, check: args.check === true });
  for (const line of lines) (code === 2 ? console.error : console.log)(line);
  process.exit(code);
}
