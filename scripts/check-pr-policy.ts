import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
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

function ticketNumberFromBranch(branch: string): { number: string; slug: string } | undefined {
  const slug = branch.split('/').slice(1).join('/');
  const match = /^([0-9]+)-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(slug);
  return match ? { number: match[1], slug: match[2] } : undefined;
}

function ticketFilesFor(number: string, cwd: string): { folder: TicketFolder; path: string }[] {
  const planRoot = resolve(cwd, 'docs/supporting/plan/tasks');
  const candidates: { folder: TicketFolder; path: string }[] = [];
  for (const folder of TICKET_FOLDERS) {
    for (const file of listMarkdownFiles(resolve(planRoot, folder))) {
      if (file.startsWith(`${number}-`)) candidates.push({ folder, path: resolve(planRoot, folder, file) });
    }
  }
  return candidates;
}

const statusOf = (content: string) => /^status:\s*(\S+)\s*$/m.exec(content)?.[1];

export function checkTicketLifecycle(branch: string, cwd = resolve('.')): string[] {
  const ticket = ticketNumberFromBranch(branch);
  if (!ticket) return [];

  const candidates = ticketFilesFor(ticket.number, cwd);
  if (candidates.length !== 1) {
    return [`R15: branch ${branch} must match exactly one Ticket numbered ${ticket.number}`];
  }

  const { folder, path } = candidates[0];
  const name = basename(path);
  const content = readFileSync(path, 'utf8');
  const status = statusOf(content);
  if (!status || !(TICKET_STATUSES as readonly string[]).includes(status)) {
    return [`R15: Ticket ${name} has unknown status ${status ?? '(missing)'}; use one of ${TICKET_STATUSES.join(', ')}`];
  }

  // docs/agents/ticket-flow.md bước 9: đóng Ticket trong cùng PR, nên `done` ở `done/` là hợp lệ trên branch.
  const expectedFolder = FOLDER_OF_STATUS[status as TicketStatus];
  if (folder !== expectedFolder) {
    return [`R15: Ticket ${name} has status ${status} but sits in ${folder}/; move it to ${expectedFolder}/`];
  }
  const started = /-\s+\[[xX]\]/.test(content);
  if (started && (status === 'todo' || status === 'ready-for-agent')) {
    return [`R15: Ticket ${name} has ticked items but status is ${status}; set it to in-progress`];
  }
  return [];
}

// R16 (warning only): docs/agents/ticket-flow.md step 9 closes the Ticket in its own PR. A PR that delivers only
// part of a Ticket (e.g. 104) legitimately leaves it open, so this never fails the job.
export function ticketCloseWarnings(branch: string, cwd = resolve('.')): string[] {
  const ticket = ticketNumberFromBranch(branch);
  if (!ticket) return [];
  const candidates = ticketFilesFor(ticket.number, cwd);
  if (candidates.length !== 1) return [];
  const status = statusOf(readFileSync(candidates[0].path, 'utf8'));
  if (status === 'done' || status === 'wontfix') return [];
  const name = basename(candidates[0].path);
  return [`R16: Ticket ${name} is still ${status}; close it in this PR (docs/agents/ticket-flow.md step 9) unless the PR delivers only part of it`];
}

const TICKET_STATUSES = ['todo', 'ready-for-agent', 'in-progress', 'done', 'wontfix'] as const;
type TicketStatus = (typeof TICKET_STATUSES)[number];
const TICKET_FOLDERS = ['todo', 'done', 'wontfix'] as const;
type TicketFolder = (typeof TICKET_FOLDERS)[number];
const FOLDER_OF_STATUS: Record<TicketStatus, TicketFolder> = {
  todo: 'todo',
  'ready-for-agent': 'todo',
  'in-progress': 'todo',
  done: 'done',
  wontfix: 'wontfix',
};

/** Thư mục chưa có (repo mới, test tạm) coi như rỗng; lỗi I/O khác vẫn ném ra để CI báo. */
function listMarkdownFiles(directory: string): string[] {
  try {
    return readdirSync(directory).filter((file) => file.endsWith('.md'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export function checkPrPolicy(branch: string, baseSha: string, headSha: string, cwd = resolve('.')): string[] {
  return [...checkBranchName(branch), ...checkNoMergeCommits(baseSha, headSha, cwd), ...checkTicketLifecycle(branch, cwd)];
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const [branch, baseSha, headSha] = process.argv.slice(2);
  if (!branch || !baseSha || !headSha) {
    console.error('Usage: tsx scripts/check-pr-policy.ts <branch> <base-sha> <head-sha>');
    process.exit(2);
  }
  for (const warning of ticketCloseWarnings(branch)) console.log(`::warning::${warning}`);
  const errors = checkPrPolicy(branch, baseSha, headSha);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('PR policy checks passed.');
}
