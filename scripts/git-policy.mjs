import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const AI_AGENT_NAMES =
  '(claude|copilot|codex|chatgpt|openai|gpt|gemini|cursor|windsurf|cline|aider|devin|codeium|cody|tabnine|opencode|roo|continue|augment|replit|ai|agent|bot)';
const AI_TOOL_NAME = new RegExp(
  '\\b(claude|copilot|codex|chatgpt|openai|gpt|gemini|cursor|windsurf|cline|aider|devin|codeium|cody|tabnine|opencode|roo|continue|augment|replit)\\b',
  'i',
);
const AI_ATTRIBUTION = new RegExp(
  `((co-authored-by|assisted-by|reviewed-by|generated-by):\\s*.*\\b${AI_AGENT_NAMES}\\b|generated\\s+(with|by)\\s+.*\\b${AI_AGENT_NAMES}\\b|ai-generated|noreply@anthropic\\.com)`,
  'i',
);

const REQUIRED_PR_SECTIONS = [
  '# Pull Request',
  '## 1. Type',
  '## 2. Summary',
  '## 3. Input / Output',
  '### Input',
  '### Output',
  '## 4. Changes',
  '## 5. Verification',
];

// The Conventional Commits types of docs/agents/git-flow.md section 4. commitlint reads this list;
// .github/workflows/pr-title-check.yml and pr-metadata.yml keep their own copy.
export const COMMIT_TYPES = [
  'feat',
  'fix',
  'refactor',
  'perf',
  'security',
  'chore',
  'docs',
  'test',
  'architecture',
  'style',
  'ci',
  'build',
  'revert',
];
const PR_TYPE_LINE = new RegExp(`^- \\[[xX]\\] (${COMMIT_TYPES.join('|')})$`);

// `feat(cart)!: add guest cart` -> `feat`
export function commitTypeOf(title) {
  return /^(\w+)(?:\([^)]*\))?!?:/.exec(title ?? '')?.[1];
}

// GitHub builds the squash commit after every PR check has passed: it adds ` (#123)` to the PR title and `* `
// to each commit title. A title of 91-100 characters then breaks commitlint's 100-character lines on `dev`,
// where it cannot be fixed. The limit leaves room for both.
export const MAX_TITLE_LENGTH = 90;

/** The problem with the length of a commit or PR title, or undefined. A ` (#123)` at the end does not count. */
export function titleLengthError(title) {
  const { length } = (title ?? '').replace(/ \(#\d+\)$/, '');
  if (length <= MAX_TITLE_LENGTH) return undefined;
  return `Tiêu đề tối đa ${MAX_TITLE_LENGTH} ký tự để còn chỗ cho phần GitHub thêm khi squash (hiện ${length})`;
}

export function validateCommitMessage(message) {
  const errors = [];
  if (AI_ATTRIBUTION.test(message ?? '') || AI_TOOL_NAME.test(message ?? '')) {
    errors.push('Commit message không được chứa AI/tool/agent attribution');
  }
  return { valid: errors.length === 0, errors };
}

// Commit do Dependabot tạo (kể cả sau khi squash-merge vào `dev`): header `bump`
// với scope deps và trailer ký tên của Dependabot. Body chứa release notes của
// bên thứ ba nên có thể vượt độ dài dòng hoặc nhắc tên công cụ AI.
const DEPENDABOT_HEADER = /^(chore|ci)\(deps(-dev)?\): bump /;
const DEPENDABOT_SIGNOFF = /^Signed-off-by: dependabot\[bot\] <support@github\.com>$/m;

export function isDependabotCommit(message) {
  const normalized = (message ?? '').replace(/\r/g, '');
  return DEPENDABOT_HEADER.test(normalized) && DEPENDABOT_SIGNOFF.test(normalized);
}

// With `title`, the ticked Type must be the title's type, because the PR label follows the title.
// A PR of these types may keep only sections 1, 2 and 5 of the template (docs/agents/git-flow.md section 6).
export const SHORT_BODY_TYPES = ['chore', 'docs', 'ci', 'test', 'style', 'build', 'revert'];
const SHORT_BODY_SECTIONS = ['# Pull Request', '## 1. Type', '## 2. Summary', '## 5. Verification'];

export function validatePullRequestBody(body, { title } = {}) {
  const errors = [];
  const normalized = (body ?? '').replace(/\r/g, '');

  const ticked = normalized
    .split('\n')
    .map((line) => PR_TYPE_LINE.exec(line)?.[1])
    .filter(Boolean);
  // Without a title the ticked box decides; with one, a mismatch is reported below anyway.
  const type = title !== undefined ? commitTypeOf(title) : ticked.length === 1 ? ticked[0] : undefined;
  const required = SHORT_BODY_TYPES.includes(type) ? SHORT_BODY_SECTIONS : REQUIRED_PR_SECTIONS;

  for (const section of required) {
    if (!normalized.includes(section)) {
      errors.push(`Missing required section: ${section}`);
    }
  }

  if (ticked.length !== 1) {
    errors.push(`Tick exactly one PR Type checkbox (found ${ticked.length})`);
  } else if (title !== undefined && ticked[0] !== commitTypeOf(title)) {
    errors.push(`PR Type checkbox "${ticked[0]}" must match the title type "${commitTypeOf(title) ?? '(none)'}"`);
  }

  const lengthError = titleLengthError(title);
  if (lengthError) errors.push(lengthError);

  const verificationStart = normalized.indexOf('## 5. Verification');
  if (verificationStart === -1) {
    errors.push('Missing PR verification section');
  } else {
    const nextSectionStart = normalized.indexOf('\n## 6.', verificationStart);
    const text = nextSectionStart === -1 ? normalized.slice(verificationStart) : normalized.slice(verificationStart, nextSectionStart);
    if (!/^- \[[xX]\] Code review: .+/m.test(text)) {
      errors.push('Record the code-review outcome under ## 5. Verification');
    }
    if (/Code review:.*(chưa chạy|không chạy|bỏ qua|skip(ped)?|not run|pending)/i.test(text)) {
      errors.push('Code review outcome says review was skipped or not run');
    }
  }

  if (AI_ATTRIBUTION.test(normalized)) {
    errors.push('PR body không được chứa AI/tool/agent attribution');
  }

  return { valid: errors.length === 0, errors };
}

async function readStdin() {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

// Change groups (docs/agents/git-flow.md section 9), lightest first. A change belongs to the
// heaviest group among its files; a heavier group runs more checks.
export const CHANGE_GROUPS = ['docs', 'ci', 'test', 'tooling', 'code'];
const TOOLING_PATH = /^(scripts|\.claude|\.husky|\.agents|\.codex)\//;
// Scripts that the app build or the e2e specs use: they count as `code`, so those jobs run.
const APP_SCRIPT =
  /^scripts\/(write-openapi\.ts|e2e-contract-coverage\.ts|category-leaf-audit\.ts|product-image-audit\.ts|legacy-auth-[a-z]+\.sql|test-db-sync\.sh)$/;
const TEST_FILE = /(^|\/)(e2e|test)\/|\.(test|spec)\.[cm]?[jt]sx?$/;

export function changeGroupOf(file) {
  const path = file.replace(/\\/g, '/');
  if (/\.mdx?$/i.test(path)) return 'docs';
  if (path.startsWith('.github/')) return 'ci';
  if (APP_SCRIPT.test(path)) return 'code';
  if (TOOLING_PATH.test(path)) return 'tooling';
  if (TEST_FILE.test(path)) return 'test';
  return 'code';
}

/** The heaviest group among the changed files; no files counts as docs. */
export function changeGroup(files) {
  return files.reduce((heaviest, file) => {
    const group = changeGroupOf(file);
    return CHANGE_GROUPS.indexOf(group) > CHANGE_GROUPS.indexOf(heaviest) ? group : heaviest;
  }, 'docs');
}

// E2E runs when any changed file is a test or app code, even when a tooling file makes the
// change group heavier (`test/a.e2e-spec.ts` plus `scripts/x.ts` is `tooling` but needs e2e).
export function needsE2e(files) {
  return files.some((file) => ['test', 'code'].includes(changeGroupOf(file)));
}

// Files outside TOOLING_PATH that the tooling specs read.
const TOOLING_INPUT = /^\.github\/(pull_request_template\.md|(instructions|hooks)\/)/;
// Root config (package.json, lockfile, tsconfig, .nvmrc, ...) and the CI workflow itself can affect every job.
const affectsEveryJob = (path) => path === '.github/workflows/ci.yml' || (!path.includes('/') && changeGroupOf(path) === 'code');

/**
 * The groups of ci.yml jobs a pull request needs (docs/agents/git-flow.md section 9):
 * `types` typecheck; `app` unit tests and e2e; `code` build and OpenAPI contract; `tooling` tooling tests.
 */
export function ciScope(files) {
  const paths = files.map((file) => file.replace(/\\/g, '/'));
  const groups = new Set(paths.map(changeGroupOf));
  const all = paths.length === 0 || paths.some(affectsEveryJob);
  return {
    types: all || ['test', 'tooling', 'code'].some((group) => groups.has(group)),
    app: all || needsE2e(paths),
    code: all || groups.has('code'),
    tooling: all || paths.some((path) => TOOLING_PATH.test(path) || TOOLING_INPUT.test(path)),
  };
}

// The PR types whose title promises which files change: a `docs` PR changes docs only, a `test` PR tests (and docs).
const TYPE_ALLOWED_GROUPS = { docs: ['docs'], test: ['docs', 'test'] };
// The only PR types that may change .github/workflows/ (a revert restores a workflow as it was).
const WORKFLOW_TYPES = ['ci', 'revert'];

export function validateTypeMatchesChanges(title, files) {
  const type = commitTypeOf(title);
  const allowed = TYPE_ALLOWED_GROUPS[type];
  const errors = [];
  if (allowed) {
    // A test file counts as a test wherever it lives, so a tooling spec under scripts/ fits a `test` PR.
    const isTestFile = (file) => TEST_FILE.test(file.replace(/\\/g, '/'));
    const outside = files.filter((file) => !allowed.includes(changeGroupOf(file)) && !(allowed.includes('test') && isTestFile(file)));
    if (outside.length > 0) {
      errors.push(`A "${type}" PR may change only ${allowed.join(' and ')} files; pick another type for: ${outside.slice(0, 5).join(', ')}`);
    }
  }
  // A workflow change is a CI decision: a title of another type would hide it in the squash commit,
  // as when PR #270 "chore(readme)" dropped the e2e job.
  const workflows = files.filter((file) => file.replace(/\\/g, '/').startsWith('.github/workflows/'));
  if (workflows.length > 0 && !WORKFLOW_TYPES.includes(type)) {
    errors.push(`A PR that changes ${workflows.slice(0, 3).join(', ')} must have the type ci; use the ci type for this PR`);
  }
  return { valid: errors.length === 0, errors };
}

const fileList = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

async function main() {
  const [kind, file, title] = process.argv.slice(2);
  if (!kind || !file) {
    console.error('Usage: node scripts/git-policy.mjs <pr|commit|group|ci-scope|changes> <file|-> [PR title]');
    console.error('  group: print the change group of a file list; changes: check the title type against it');
    console.error('  ci-scope: print one key=true|false line per group of ci.yml jobs');
    process.exit(2);
  }

  let content;
  try {
    // `-` reads stdin, so wrappers such as scripts/check-pr-body.sh can pipe a body in.
    content = file === '-' ? await readStdin() : await readFile(file, 'utf8');
  } catch (error) {
    console.error(`Could not read ${file}: ${error.message}`);
    process.exit(2);
  }

  if (kind === 'group') {
    console.log(changeGroup(fileList(content)));
    return;
  }

  if (kind === 'ci-scope') {
    for (const [key, value] of Object.entries(ciScope(fileList(content)))) console.log(`${key}=${value}`);
    return;
  }

  const result =
    kind === 'pr'
      ? validatePullRequestBody(content, { title })
      : kind === 'commit'
        ? validateCommitMessage(content)
        : kind === 'changes'
          ? validateTypeMatchesChanges(title ?? '', fileList(content))
          : null;

  if (!result) {
    console.error(`Unknown policy kind: ${kind}`);
    process.exit(2);
  }
  if (!result.valid) {
    for (const error of result.errors) console.error(`Blocked: ${error}`);
    process.exit(1);
  }
}

// Run the CLI only when this file is the entry point. Compare real paths so Windows
// separators and short (8.3) names do not hide the match.
function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  await main();
}
