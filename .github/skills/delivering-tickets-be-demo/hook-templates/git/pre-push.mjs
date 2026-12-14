// pre-push: no push to a protected branch, no force push, and a new branch name follows git.branchPattern.
import { readFileSync } from 'node:fs';
import { git, loadRules, pushProblems, report } from './rules.mjs';

const lines = readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean);
const isAncestor = (ancestor, descendant) => git(['merge-base', '--is-ancestor', ancestor, descendant]).ok;
report('pre-push', pushProblems(lines, loadRules(), isAncestor));
