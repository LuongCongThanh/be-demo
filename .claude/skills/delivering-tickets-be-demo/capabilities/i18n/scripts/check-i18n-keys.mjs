// i18n check for one ticket: every key the ticket added to any locale file exists in every locale file with a non-empty
// string. Locale files often differ before any ticket, so only the keys added since the base are checked.
//   node <skill>/capabilities/i18n/scripts/check-i18n-keys.mjs [--since <ref>]
// Locale files: capabilities.i18n.files, else localePaths (JSON, nested or flat). Another format → set
// capabilities.i18n.check to the project's own tool.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig } from '../../../scripts/lib/config.mjs';
import { git, ticketBase } from '../../../scripts/lib/git.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';

export function flattenKeys(node, prefix = '') {
  return Object.entries(node ?? {}).flatMap(([name, value]) =>
    value && typeof value === 'object' && !Array.isArray(value) ? flattenKeys(value, `${prefix}${name}.`) : [[`${prefix}${name}`, value]]);
}

// current / base: { <file>: Map(key → value) } and { <file>: Set(key) }.
export function keyProblems({ current, base }) {
  const files = Object.keys(current);
  const added = new Set(files.flatMap(file => [...current[file].keys()].filter(key => !base[file]?.has(key))));
  const problems = [];
  for (const key of [...added].sort()) {
    for (const file of files) {
      const value = current[file].get(key);
      if (value === undefined) problems.push(`${key}: missing in ${file}`);
      else if (typeof value !== 'string' || value.trim() === '') problems.push(`${key}: empty in ${file}`);
    }
  }
  return { added: added.size, problems };
}

export const localeFiles = config => config.capabilities?.i18n?.files ?? config.localePaths ?? [];

export function checkI18n({ config, since, cwd = process.cwd() }) {
  const files = localeFiles(config);
  if (files.length === 0) return { ok: false, lines: ['I18N RED: no locale files (capabilities.i18n.files or localePaths)'] };
  const unsupported = files.filter(file => path.extname(file).toLowerCase() !== '.json');
  if (unsupported.length) return { ok: false, lines: [`I18N RED: only JSON locale files are supported here (${unsupported.join(', ')}); set capabilities.i18n.check to the project's tool`] };
  const ref = since ?? ticketBase({ baseBranch: config.git.baseBranch, cwd });
  const current = {};
  const base = {};
  for (const file of files) {
    const full = path.join(cwd, file);
    current[file] = new Map(existsSync(full) ? flattenKeys(JSON.parse(readFileSync(full, 'utf8'))) : []);
    const old = ref ? git(['show', `${ref}:${file}`], { cwd, allowFail: true }) : { ok: false };
    base[file] = new Set(old.ok ? flattenKeys(JSON.parse(old.out)).map(([key]) => key) : []);
  }
  const { added, problems } = keyProblems({ current, base });
  return {
    ok: problems.length === 0,
    lines: [...problems.map(problem => `FAIL i18n: ${problem}`), problems.length ? 'I18N RED' : `I18N OK (${added} keys added since ${ref ?? 'nothing'} · ${files.length} locale files)`],
  };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const { exists, config } = loadConfig();
  if (!exists) fail('No delivery.config.json in this folder');
  const { ok, lines } = checkI18n({ config, since: args.since });
  for (const line of lines) console.log(line);
  process.exit(ok ? 0 : 1);
}
