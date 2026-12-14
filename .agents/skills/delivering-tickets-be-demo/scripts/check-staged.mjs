// Pre-commit check for a ticket commit: no secret, generated output, unapproved large file, token-shaped text or
// focused / skipped test may be staged. Run from the project root after `git add`:
//   node <skill>/scripts/check-staged.mjs --key PROJ-260 [--fix]   # --fix unstages generated files
import { statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { evidenceDir, isTestFile, loadConfig, posix, stateDir, ticketDir } from './lib/config.mjs';
import { git, stagedFiles } from './lib/git.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState } from './lib/state-io.mjs';
import { SECRET_PATTERNS } from './check-state.mjs';

export function globToRegex(glob) {
  let pattern = '';
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      pattern += glob[index + 2] === '/' ? '(?:.*/)?' : '.*';
      index += glob[index + 2] === '/' ? 2 : 1;
    } else if (char === '*') pattern += '[^/]*';
    else if (char === '?') pattern += '[^/]';
    else pattern += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${pattern}$`);
}

export const matchesGlob = (file, glob) => (glob.includes('/') ? globToRegex(glob).test(file) : globToRegex(glob).test(path.posix.basename(file)));

export function stagedProblems({ files, config, key, state, readStaged, sizeOf }) {
  const problems = [];
  const scanned = [stateDir(config, key), evidenceDir(config, key), ticketDir(config, key)];
  const approvedLarge = new Set(state?.approvedLargeFiles ?? []);
  const limit = (config.evidence?.maxFileMB ?? 5) * 1024 * 1024;
  const forbidden = (config.guards?.forbiddenTestPatterns ?? []).map(source => new RegExp(source));
  for (const raw of files) {
    const file = posix(raw);
    if (config.guards.secretPaths.some(glob => matchesGlob(file, glob))) problems.push({ kind: 'secret', file, message: `secret file staged: ${file}` });
    if (config.guards.generatedPaths.some(prefix => file.startsWith(prefix))) problems.push({ kind: 'generated', file, message: `generated output staged: ${file}` });
    const size = sizeOf(file);
    if (size > limit && !approvedLarge.has(file)) problems.push({ kind: 'large', file, message: `${file} is ${(size / 1024 / 1024).toFixed(1)} MB (> ${config.evidence.maxFileMB} MB) and not approved at G2` });
    const text = scanned.some(prefix => file.startsWith(`${prefix}/`)) || isTestFile(config, file) ? readStaged(file) : null;
    if (text && scanned.some(prefix => file.startsWith(`${prefix}/`)) && SECRET_PATTERNS.some(pattern => pattern.test(text))) {
      problems.push({ kind: 'token', file, message: `token-shaped text in ${file}` });
    }
    if (text && isTestFile(config, file) && forbidden.some(pattern => pattern.test(text))) problems.push({ kind: 'focus', file, message: `focused or skipped test in ${file}` });
  }
  return problems;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['fix'] });
  if (!args.key) fail('Usage: check-staged.mjs --key <KEY> [--fix]');
  const { config } = loadConfig();
  const { state } = readState(config, args.key);
  const files = stagedFiles();
  const readStaged = file => {
    const result = git(['show', `:${file}`], { allowFail: true });
    return result.ok && !result.out.includes('\u0000') ? result.out : null;
  };
  const sizeOf = file => {
    try {
      return statSync(file).size;
    } catch {
      return 0;
    }
  };
  let problems = stagedProblems({ files, config, key: args.key, state, readStaged, sizeOf });
  if (args.fix) {
    const generated = problems.filter(problem => problem.kind === 'generated').map(problem => problem.file);
    if (generated.length) {
      git(['restore', '--staged', '--', ...generated]);
      console.log(`UNSTAGED ${generated.length} generated file(s)`);
      problems = problems.filter(problem => problem.kind !== 'generated');
    }
  }
  for (const problem of problems) console.log(`FAIL staged: ${problem.message}`);
  console.log(problems.length ? 'STAGED RED' : `STAGED OK (${files.length} files)`);
  process.exit(problems.length ? 1 : 0);
}
