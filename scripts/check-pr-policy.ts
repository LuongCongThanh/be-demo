import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// R13: must stay identical to the regex in .husky/pre-push; check-pr-policy.spec.ts enforces it.
export const BRANCH_NAME_PATTERN = /^(feature|fix|chore|docs|hotfix)\/[a-z0-9]+(-[a-z0-9]+)*$/;

export function checkBranchName(branch: string): string[] {
  if (BRANCH_NAME_PATTERN.test(branch)) return [];
  return [`R13: invalid branch name: ${branch} (expected <feature|fix|chore|docs|hotfix>/kebab-case)`];
}

// R12: a PR branch is rebased onto its base, never merged with it.
export function checkNoMergeCommits(baseSha: string, headSha: string, cwd = resolve('.')): string[] {
  const merges = execFileSync('git', ['log', '--merges', '--format=%h %s', `${baseSha}..${headSha}`], {
    cwd,
    encoding: 'utf8',
  }).trim();
  if (!merges) return [];
  return merges.split('\n').map((commit) => `R12: merge commit not allowed, rebase instead: ${commit}`);
}

export function checkPrPolicy(branch: string, baseSha: string, headSha: string, cwd = resolve('.')): string[] {
  return [...checkBranchName(branch), ...checkNoMergeCommits(baseSha, headSha, cwd)];
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const [branch, baseSha, headSha] = process.argv.slice(2);
  if (!branch || !baseSha || !headSha) {
    console.error('Usage: tsx scripts/check-pr-policy.ts <branch> <base-sha> <head-sha>');
    process.exit(2);
  }
  const errors = checkPrPolicy(branch, baseSha, headSha);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('PR policy checks passed.');
}
