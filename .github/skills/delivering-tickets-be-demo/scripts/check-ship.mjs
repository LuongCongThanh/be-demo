// Ship check for one ticket. Run from the project root:
//   node <skill>/scripts/check-ship.mjs --key PROJ-260 --branch-only   # phase 1: the integration branch name is valid
//   node <skill>/scripts/check-ship.mjs --key PROJ-260                 # before commit / push
// FAIL lines block the push until the user decides; WARN lines are G2 decisions.
import { parseArgs } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { currentBranch, git, isAncestor, refExists } from './lib/git.mjs';
import { fail, isMain } from './lib/main.mjs';
import { readState } from './lib/state-io.mjs';

const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function commitSubjectRegex(format, key) {
  const parts = format.split(/(<[^>]+>)/).map(part => {
    if (part === '<KEY>') return escapeRegex(key);
    if (/^<[^>]+>$/.test(part)) return '.+';
    return escapeRegex(part);
  });
  return new RegExp(`^${parts.join('')}$`);
}

export const slug = text => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function branchProblems({ branch, config, key, title, onOrigin }) {
  if (!branch) return ['no branch checked out'];
  if (config.git.protectedBranches.includes(branch)) return [`${branch} is protected: work on an integration branch (suggest feat/${key}-${slug(title ?? 'work')})`];
  if (onOrigin || new RegExp(config.git.branchPattern).test(branch)) return [];
  return [`branch ${branch} does not match ${config.git.branchPattern}: rename to feat/${key}-${slug(title ?? 'work')}`];
}

// why: the committed state.json cannot hold the sha of the commit that contains it (phase 7 amends), so the key in the subject also identifies the ticket's commits.
export const subjectHasKey = (subject, key) => new RegExp(`(^|[^A-Za-z0-9])${escapeRegex(key)}([^A-Za-z0-9]|$)`).test(subject);

export function foreignCommits(log, { key, ticketShas }) {
  return log.split(/\r?\n/).filter(Boolean).map(line => {
    const [sha, ...subject] = line.split(' ');
    return { sha, subject: subject.join(' ') };
  }).filter(commit => !ticketShas.some(known => commit.sha.startsWith(known) || known.startsWith(commit.sha))
    && !subjectHasKey(commit.subject, key) && !/^(Merge|Revert) /.test(commit.subject));
}

export function shipCheck({ config, key, state, cwd = process.cwd() }) {
  const lines = [];
  const branch = currentBranch(cwd);
  if (branch !== state.branch) lines.push(`FAIL branch: on ${branch || '(detached)'}, the ticket's integration branch is ${state.branch}`);
  const onOrigin = refExists(`origin/${branch}`, cwd);
  for (const problem of branchProblems({ branch, config, key, title: state.title, onOrigin })) lines.push(`FAIL branch: ${problem}`);

  const ticketShas = (state.commits ?? []).map(commit => commit.sha);
  const gone = ticketShas.filter(sha => !isAncestor(sha, 'HEAD', cwd));
  const onHead = git(['log', '--format=%s', '-n', '200', 'HEAD'], { cwd, allowFail: true }).out.split(/\r?\n/).some(subject => subjectHasKey(subject, key));
  const stale = onHead ? [] : gone;
  if (stale.length) lines.push(`FAIL commits: not on HEAD (rebased or squashed?): ${stale.join(', ')}`);
  const subjectRegex = commitSubjectRegex(config.git.commitFormat, key);
  for (const sha of ticketShas.filter(sha => !gone.includes(sha))) {
    const subject = git(['log', '-1', '--format=%s', sha], { cwd, allowFail: true }).out;
    if (!subjectRegex.test(subject)) lines.push(`FAIL commits: ${sha.slice(0, 7)} subject "${subject}" does not match ${config.git.commitFormat}`);
  }

  const upstream = [`origin/${branch}`, `origin/${config.git.baseBranch}`, config.git.baseBranch].find(ref => refExists(ref, cwd));
  if (upstream) {
    const log = git(['log', '--format=%H %s', `${upstream}..HEAD`], { cwd, allowFail: true }).out;
    const foreign = foreignCommits(log, { key, ticketShas });
    if (foreign.length) lines.push(`FAIL commits: commits on the branch that are not this ticket's: ${foreign.map(commit => `${commit.sha.slice(0, 7)} ${commit.subject}`).join('; ')}`);
  }
  const base = `origin/${config.git.baseBranch}`;
  if (refExists(base, cwd) && !isAncestor(base, 'HEAD', cwd)) lines.push(`WARN base: ${base} is not merged into ${branch}`);
  const dirty = git(['status', '--porcelain'], { cwd, allowFail: true }).out.split(/\r?\n/).filter(Boolean)
    .map(line => line.slice(3)).filter(file => !(state.acceptedPreexisting ?? []).some(entry => (entry.endsWith('/') ? file.startsWith(entry) : file === entry)));
  if (dirty.length) lines.push(`WARN tree: uncommitted files: ${dirty.slice(0, 10).join(', ')}${dirty.length > 10 ? ` (+${dirty.length - 10})` : ''}`);
  return lines;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['branch-only'] });
  if (!args.key) fail('Usage: check-ship.mjs --key <KEY> [--branch-only]');
  const { config } = loadConfig();
  const { state } = readState(config, args.key);
  let lines;
  if (args['branch-only']) {
    const branch = currentBranch();
    lines = branchProblems({ branch, config, key: args.key, title: state?.title, onOrigin: refExists(`origin/${branch}`) }).map(problem => `FAIL branch: ${problem}`);
  } else {
    if (!state) fail(`Missing state for ${args.key}`);
    lines = shipCheck({ config, key: args.key, state });
  }
  for (const line of lines) console.log(line);
  const failed = lines.some(line => line.startsWith('FAIL'));
  console.log(failed ? 'SHIP RED' : 'SHIP OK');
  process.exit(failed ? 1 : 0);
}
