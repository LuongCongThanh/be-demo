// Thin wrappers around git, run in the project root.
import { spawnSync } from 'node:child_process';

export function git(args, { cwd = process.cwd(), allowFail = false } = {}) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(' ')} failed: ${(result.stderr || result.stdout).trim()}`);
  }
  return { ok: result.status === 0, out: (result.stdout ?? '').trim() };
}

const lines = text => text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);

export const currentBranch = cwd => git(['branch', '--show-current'], { cwd, allowFail: true }).out;

export const hasCommits = cwd => git(['rev-parse', '--verify', 'HEAD'], { cwd, allowFail: true }).ok;

// Files changed for the ticket: committed since <since> (when given), staged, unstaged and untracked.
export function changedFiles({ since, cwd } = {}) {
  const files = new Set();
  if (hasCommits(cwd)) {
    for (const file of lines(git(['diff', '--name-only', since ?? 'HEAD'], { cwd, allowFail: true }).out)) files.add(file);
    for (const file of lines(git(['diff', '--name-only', '--cached'], { cwd, allowFail: true }).out)) files.add(file);
  } else {
    for (const file of lines(git(['ls-files'], { cwd, allowFail: true }).out)) files.add(file);
  }
  for (const file of lines(git(['ls-files', '--others', '--exclude-standard'], { cwd, allowFail: true }).out)) files.add(file);
  return [...files].sort();
}

export const stagedFiles = cwd => lines(git(['diff', '--cached', '--name-only', '--diff-filter=ACMR'], { cwd, allowFail: true }).out);

export const isAncestor = (ancestor, descendant, cwd) =>
  git(['merge-base', '--is-ancestor', ancestor, descendant], { cwd, allowFail: true }).ok;

export const refExists = (ref, cwd) => git(['rev-parse', '--verify', '--quiet', ref], { cwd, allowFail: true }).ok;

// why: a ticket's work is everything since it left the base branch; HEAD alone would miss its committed slices.
export function ticketBase({ baseBranch = 'main', cwd } = {}) {
  for (const ref of [`origin/${baseBranch}`, baseBranch]) {
    if (!refExists(ref, cwd)) continue;
    const base = git(['merge-base', 'HEAD', ref], { cwd, allowFail: true });
    if (base.ok && base.out) return base.out;
  }
  return hasCommits(cwd) ? 'HEAD' : null;
}

export const filesInCommits = (shas, cwd) => {
  const files = new Set();
  for (const sha of shas) {
    for (const file of lines(git(['show', '--name-only', '--format=', sha], { cwd, allowFail: true }).out)) files.add(file);
  }
  return [...files];
};
