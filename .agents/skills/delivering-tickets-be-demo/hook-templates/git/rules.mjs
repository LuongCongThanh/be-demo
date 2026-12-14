// Git conventions for the commit-msg, pre-commit and pre-push hooks, read from delivery.config.json.
// Copied into the project by the delivering-tickets skill (install-hooks.mjs); the project owns this copy and may edit
// it. It imports nothing from the skill, so the hooks hold for every committer, with or without the skill installed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  git: {
    protectedBranches: ['main', 'master'],
    branchPattern: '^(feat|fix|refactor|chore|hotfix|docs|test|ci)/[A-Za-z0-9._-]+$',
    keyPattern: '[A-Z][A-Z0-9]+-\\d+',
    commitFormat: '<KEY>: <description>',
    exemptSubjectPattern: '^(Merge |Revert |fixup! |squash! |amend! )',
  },
  testFilePattern: '(\\.|_)(test|spec)\\.[cm]?[jt]sx?$|(^|/)test_[^/]+\\.py$|_test\\.(py|go)$',
  guards: {
    forbiddenTestPatterns: ['\\b(it|test|describe)\\.(only|skip)\\(', '\\bx(it|describe)\\('],
    secretPaths: ['.env', '.env.*', '**/.auth/**', '**/*.pem', '**/*.key'],
    generatedPaths: [],
    attributionPatterns: ['\\bclaude\\b', '\\banthropic\\b', 'generated with', 'co-authored-by:.*\\b(copilot|cursor|openai|chatgpt|gemini|codex|claude)\\b', '🤖'],
  },
};

export function loadRules(cwd = process.cwd()) {
  let dir = cwd;
  while (!existsSync(path.join(dir, 'delivery.config.json')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  const file = path.join(dir, 'delivery.config.json');
  const raw = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  return {
    git: { ...DEFAULTS.git, ...raw.git },
    testFilePattern: raw.testFilePattern ?? DEFAULTS.testFilePattern,
    guards: { ...DEFAULTS.guards, ...raw.guards },
  };
}

const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function subjectRegex(rules) {
  const body = rules.git.commitFormat
    .split(/(<[^>]+>)/)
    .map(part => {
      if (part === '<KEY>') return `(?:${rules.git.keyPattern})`;
      return /^<[^>]+>$/.test(part) ? '\\S.*' : escapeRegex(part);
    })
    .join('');
  return new RegExp(`^${body}$`);
}

export const cleanMessage = raw =>
  raw
    .split(/\r?\n/)
    .filter(line => !line.startsWith('#'))
    .join('\n')
    .trim();

export function commitMessageProblems(raw, rules) {
  const message = cleanMessage(raw);
  const subject = message.split('\n')[0] ?? '';
  const problems = [];
  const attribution = rules.guards.attributionPatterns.find(source => new RegExp(source, 'iu').test(message));
  if (attribution) problems.push(`the message mentions an AI tool or attribution (matched /${attribution}/): remove it`);
  if (!new RegExp(rules.git.exemptSubjectPattern).test(subject) && !subjectRegex(rules).test(subject)) {
    problems.push(`subject "${subject}" must match "${rules.git.commitFormat}" (key: /${rules.git.keyPattern}/)`);
  }
  return problems;
}

export function branchProblem(name, rules) {
  if (rules.git.protectedBranches.includes(name) || new RegExp(rules.git.branchPattern).test(name)) return null;
  return `branch "${name}" must match /${rules.git.branchPattern}/`;
}

export function globToRegex(glob) {
  let pattern = '';
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      pattern += glob[index + 2] === '/' ? '(?:.*/)?' : '.*';
      index += glob[index + 2] === '/' ? 2 : 1;
    } else if (char === '*') pattern += '[^/]*';
    else if (char === '?') pattern += '[^/]';
    else pattern += escapeRegex(char);
  }
  return new RegExp(`^${pattern}$`);
}

// A glob without "/" matches the file name in any folder, like .gitignore.
export const matchesGlob = (file, glob) => globToRegex(glob).test(glob.includes('/') ? file : path.posix.basename(file));

// readStaged(file) → the staged text, or null for a binary or unreadable file.
export function stagedProblems(files, rules, readStaged) {
  const problems = [];
  const testFile = new RegExp(rules.testFilePattern);
  const forbidden = rules.guards.forbiddenTestPatterns.map(source => new RegExp(source));
  for (const file of files) {
    if (rules.guards.secretPaths.some(glob => matchesGlob(file, glob))) problems.push(`secret file staged: ${file}`);
    if (rules.guards.generatedPaths.some(prefix => file.startsWith(prefix))) problems.push(`generated output staged: ${file}`);
    if (!testFile.test(file)) continue;
    const text = readStaged(file);
    if (text && forbidden.some(pattern => pattern.test(text))) problems.push(`focused or skipped test in ${file}`);
  }
  return problems;
}

const ZERO = /^0+$/;

// lines: what git gives pre-push on stdin, "<local ref> <local sha> <remote ref> <remote sha>".
// isAncestor(a, b) → true when a is an ancestor of b (false when a is unknown locally).
export function pushProblems(lines, rules, isAncestor) {
  const problems = [];
  for (const line of lines) {
    const [, localSha, remoteRef, remoteSha] = line.trim().split(/\s+/);
    if (!remoteRef?.startsWith('refs/heads/')) continue;
    const branch = remoteRef.slice('refs/heads/'.length);
    if (rules.git.protectedBranches.includes(branch)) {
      problems.push(`push to protected branch ${branch}: open a pull request instead`);
      continue;
    }
    if (ZERO.test(localSha)) continue;
    if (ZERO.test(remoteSha)) {
      const problem = branchProblem(branch, rules);
      if (problem) problems.push(`new ${problem}; rename with git branch -m <new-name>`);
    } else if (!isAncestor(remoteSha, localSha)) {
      problems.push(`force push to ${branch} (the remote has commits this push would drop)`);
    }
  }
  return problems;
}

export function git(args) {
  const result = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: result.status === 0, out: result.stdout ?? '' };
}

export function report(hook, problems) {
  if (!problems.length) return;
  console.error([`✖ ${hook} rejected:`, ...problems.map(problem => `  - ${problem}`)].join('\n'));
  process.exit(1);
}
