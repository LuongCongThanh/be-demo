// Dependency-direction check on the ticket's changed source files, from capabilities.boundaries.rules.
//   node <skill>/capabilities/boundaries/scripts/check-boundaries.mjs [<file> ...] [--since <ref>]
// No files given → every file changed since the base branch (committed, staged, unstaged, untracked).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, posix } from '../../../scripts/lib/config.mjs';
import { changedFiles, ticketBase } from '../../../scripts/lib/git.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';
import { checkFile, isSourceFile, ruleProblems } from './boundary-rules.mjs';

export function checkBoundaries({ config, files, since, cwd = process.cwd() }) {
  const rules = config.capabilities?.boundaries?.rules ?? [];
  if (rules.length === 0) return { ok: false, lines: ['BOUNDARIES RED: no capabilities.boundaries.rules; add rules or set capabilities.boundaries.check to the project tool'] };
  const bad = ruleProblems(rules);
  if (bad.length) return { ok: false, lines: [...bad.map(problem => `FAIL rule: ${problem}`), 'BOUNDARIES RED'] };
  const list = (files?.length ? files : changedFiles({ since: since ?? ticketBase({ baseBranch: config.git.baseBranch, cwd }) ?? undefined, cwd })).map(posix);
  const sources = list.filter(file => isSourceFile(file) && existsSync(path.join(cwd, file)));
  const problems = sources.flatMap(file => checkFile(file, readFileSync(path.join(cwd, file), 'utf8'), rules));
  return {
    ok: problems.length === 0,
    lines: [...problems.map(problem => `FAIL boundaries: ${problem}`), problems.length ? 'BOUNDARIES RED' : `BOUNDARIES OK (${sources.length} files · ${rules.length} rules)`],
  };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const { exists, config } = loadConfig();
  if (!exists) fail('No delivery.config.json in this folder');
  const { ok, lines } = checkBoundaries({ config, files: args._, since: args.since });
  for (const line of lines) console.log(line);
  process.exit(ok ? 0 : 1);
}
