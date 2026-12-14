// pre-commit: no secret file, generated output, or focused / skipped test is staged.
import { git, loadRules, report, stagedProblems } from './rules.mjs';

const files = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).out.split(/\r?\n/).filter(Boolean);
const readStaged = file => {
  const result = git(['show', `:${file}`]);
  return result.ok && !result.out.includes('\u0000') ? result.out : null;
};
report('pre-commit', stagedProblems(files, loadRules(), readStaged));
