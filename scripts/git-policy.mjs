// Synced from the fashion-store workspace (shared/git/). Edit it there, not here.
import { readFile } from 'node:fs/promises';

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

const PR_TYPE_VALUES = '(feat|fix|refactor|perf|security|chore|docs|test|architecture)';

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

export function validatePullRequestBody(body) {
  const errors = [];
  const normalized = (body ?? '').replace(/\r/g, '');

  for (const section of REQUIRED_PR_SECTIONS) {
    if (!normalized.includes(section)) {
      errors.push(`Missing required section: ${section}`);
    }
  }

  const ticked = normalized
    .split('\n')
    .filter((line) => new RegExp(`^- \\[[xX]\\] ${PR_TYPE_VALUES}$`).test(line)).length;
  if (ticked !== 1) {
    errors.push(`Tick exactly one PR Type checkbox (found ${ticked})`);
  }

  const verificationStart = normalized.indexOf('## 5. Verification');
  if (verificationStart === -1) {
    errors.push('Missing PR verification section');
  } else {
    const nextSectionStart = normalized.indexOf('\n## 6.', verificationStart);
    const text =
      nextSectionStart === -1
        ? normalized.slice(verificationStart)
        : normalized.slice(verificationStart, nextSectionStart);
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

async function main() {
  const [kind, file] = process.argv.slice(2);
  if (!kind || !file) {
    console.error('Usage: node scripts/git-policy.mjs <pr|commit> <file|->');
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

  const result =
    kind === 'pr' ? validatePullRequestBody(content) : kind === 'commit' ? validateCommitMessage(content) : null;

  if (!result) {
    console.error(`Unknown policy kind: ${kind}`);
    process.exit(2);
  }
  if (!result.valid) {
    for (const error of result.errors) console.error(`Blocked: ${error}`);
    process.exit(1);
  }
}

if (process.argv[1]?.endsWith('/scripts/git-policy.mjs')) {
  await main();
}
