#!/usr/bin/env node
// Agent PreToolUse hook for Bash: before `gh pr create` or `gh pr edit` sends a PR body,
// check it with the same rules as the pr-body CI job (git-policy.mjs), so a bad body is
// fixed locally instead of after a red check. Before a PR merge (`gh pr merge`, or the merge
// endpoint through `gh api`), ask the user, even when local settings or the permission mode
// would allow it (docs/agents/git-flow.md section 7).
//   stdin: the hook's JSON ({ tool_input: { command }, cwd }); exit 2 blocks the command;
//   a merge prints a PreToolUse `ask` decision on stdout and exits 0.
// The body must come from a file (--body-file / -F) so it can be read and checked.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validatePullRequestBody } from './git-policy.mjs';

const SEPARATOR = Symbol('separator');

/**
 * Split a shell command into words, honouring single and double quotes. An unquoted `;`, `&`,
 * `|` or newline ends a simple command and becomes the SEPARATOR token.
 */
function shellTokens(command) {
  const tokens = [];
  let word = '';
  let quote = '';
  let started = false;
  const end = () => {
    if (started) tokens.push(word);
    word = '';
    started = false;
  };
  for (const char of command) {
    if (quote) {
      if (char === quote) quote = '';
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/[;&|\n]/.test(char)) {
      end();
      if (tokens.at(-1) !== SEPARATOR) tokens.push(SEPARATOR);
    } else if (/\s/.test(char)) {
      end();
    } else {
      word += char;
      started = true;
    }
  }
  end();
  return tokens;
}

/** The simple commands of a shell command line, each as its list of words. */
export function simpleCommands(command) {
  const commands = [[]];
  for (const token of shellTokens(command)) {
    if (token === SEPARATOR) commands.push([]);
    else commands.at(-1).push(token);
  }
  return commands.filter((words) => words.length > 0);
}

/** Split a shell command into words, honouring single and double quotes. */
export function shellWords(command) {
  return simpleCommands(command).flat();
}

function optionValue(words, names) {
  for (let i = 0; i < words.length; i += 1) {
    for (const name of names) {
      if (words[i] === name) return words[i + 1];
      if (name.startsWith('--') && words[i].startsWith(`${name}=`)) return words[i].slice(name.length + 1);
    }
  }
  return undefined;
}

/** True when the command merges a pull request: `gh [flags] pr merge …` or `gh api …/pulls/<n>/merge`. */
export function mergesPullRequest(command) {
  return simpleCommands(command).some((words) => {
    const gh = words.indexOf('gh');
    if (gh === -1) return false;
    const args = words.slice(gh + 1);
    const pr = args.indexOf('pr');
    if (pr !== -1 && args[pr + 1] === 'merge') return true;
    return args.includes('api') && args.some((word) => /(^|\/)pulls\/\d+\/merge\/?$/.test(word));
  });
}

/** The PreToolUse output that hands a PR merge back to the user to approve. */
export const MERGE_ASK = {
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'ask',
    permissionDecisionReason:
      'Merging a PR needs the user: merge only after they have looked at this PR and said to merge it (docs/agents/git-flow.md section 7).',
  },
};

/**
 * Returns the problems with the PR body a `gh pr create|edit` command would send, or [] when
 * the command sends no body to check.
 */
export function checkPrCommand(command, cwd, readFile = (path) => readFileSync(path, 'utf8')) {
  let dir = cwd;
  for (const words of simpleCommands(command)) {
    if (words[0] === 'cd' && words[1]) {
      dir = isAbsolute(words[1]) || /^[A-Za-z]:[\\/]/.test(words[1]) ? words[1] : resolve(dir, words[1]);
      continue;
    }
    // `gh` must be the command word (after any `NAME=value` assignments and an `env` or `command`
    // prefix): the same words inside a commit message or heredoc line are text, not a PR command.
    const gh = words.findIndex((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word) && word !== 'env' && word !== 'command');
    if (words[gh] !== 'gh' || words[gh + 1] !== 'pr' || !['create', 'edit'].includes(words[gh + 2])) continue;
    const args = words.slice(gh + 3);
    const action = words[gh + 2];
    const bodyFile = optionValue(args, ['--body-file', '-F']);
    const inlineBody = optionValue(args, ['--body', '-b']) !== undefined;
    if (!bodyFile) {
      if (inlineBody || action === 'create') {
        return ['Write the PR body to a file and pass it with --body-file, so it can be checked against the template.'];
      }
      continue;
    }
    if (bodyFile === '-') return ['Pass the PR body as a file (--body-file <file>), not on stdin, so it can be checked.'];
    const path = isAbsolute(bodyFile) || /^[A-Za-z]:[\\/]/.test(bodyFile) ? bodyFile : resolve(dir, bodyFile);
    let body;
    try {
      body = readFile(path);
    } catch {
      return [`PR body file not found: ${path}`];
    }
    const title = optionValue(args, ['--title', '-t']);
    const { errors } = validatePullRequestBody(body, title ? { title } : {});
    if (errors.length > 0) return errors;
  }
  return [];
}

function isMain() {
  if (!process.argv[1] || !existsSync(process.argv[1])) return false;
  return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url));
}

if (isMain()) {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(input);
    } catch {
      process.exit(0);
    }
    const command = payload?.tool_input?.command;
    if (typeof command !== 'string') process.exit(0);
    if (mergesPullRequest(command)) {
      process.stdout.write(`${JSON.stringify(MERGE_ASK)}\n`);
      process.exit(0);
    }
    const problems = checkPrCommand(command, payload.cwd ?? process.cwd());
    if (problems.length === 0) process.exit(0);
    process.stderr.write(
      `PR body does not pass the pr-body check (docs/agents/git-flow.md section 6):\n${problems.map((p) => `- ${p}`).join('\n')}\n`,
    );
    process.exit(2);
  });
}
