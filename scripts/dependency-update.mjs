// Tells a dependency-update PR from any other PR, for the `contract-guard` CI job.
//
//   node scripts/dependency-update.mjs     prints `dependency=true|false` (append to $GITHUB_OUTPUT)
//
// Reads PR_TITLE, PR_AUTHOR and PR_HEAD_REF from the environment.

import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/** Dependabot (author or branch), or a Conventional Commit title with the `deps`/`deps-dev` scope. */
export function isDependencyUpdate({ title = '', actor = '', headRef = '' }) {
  if (actor === 'dependabot[bot]' || headRef.startsWith('dependabot/')) return true;
  return /^(chore|build)\(deps(-dev)?\)!?:/.test(title);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dependency = isDependencyUpdate({
    title: process.env.PR_TITLE,
    actor: process.env.PR_AUTHOR,
    headRef: process.env.PR_HEAD_REF,
  });
  console.log(`dependency=${dependency}`);
}
