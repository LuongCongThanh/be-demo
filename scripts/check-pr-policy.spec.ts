import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BRANCH_NAME_PATTERN, checkBranchName, checkNoMergeCommits, checkTicketLifecycle } from './check-pr-policy.js';

describe('R15 Ticket lifecycle', () => {
  it('rejects a numbered branch whose Ticket is missing', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'ticket-policy-'));
    try {
      expect(checkTicketLifecycle('feature/99-client-surface-header', cwd)).toEqual([
        expect.stringMatching(/^R15: branch feature\/99-client-surface-header must match exactly one Ticket numbered 99$/),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  function withTicket(folder: string, status: string, run: (cwd: string) => void) {
    const cwd = mkdtempSync(join(tmpdir(), 'ticket-policy-'));
    try {
      const directory = join(cwd, 'docs/supporting/plan/tasks', folder);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, '94-two-fixed-roles.md'), `---\nstatus: ${status}\n---\n- [x] Complete\n`);
      run(cwd);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }

  it.each(['todo', 'ready-for-agent'])('rejects ticked items while the status is %s', (status) => {
    withTicket('todo', status, (cwd) => {
      expect(checkTicketLifecycle('feature/94-two-fixed-roles', cwd)).toEqual([
        `R15: Ticket 94-two-fixed-roles.md has ticked items but status is ${status}; set it to in-progress`,
      ]);
    });
  });

  it.each([
    ['todo', 'in-progress'],
    ['done', 'done'],
    ['wontfix', 'wontfix'],
  ])('accepts a Ticket in %s/ with status %s (done in the same PR, ticket-flow step 9)', (folder, status) => {
    withTicket(folder, status, (cwd) => {
      expect(checkTicketLifecycle('feature/94-two-fixed-roles', cwd)).toEqual([]);
    });
  });

  it('rejects a status that does not match the folder', () => {
    withTicket('todo', 'done', (cwd) => {
      expect(checkTicketLifecycle('feature/94-two-fixed-roles', cwd)).toEqual([
        'R15: Ticket 94-two-fixed-roles.md has status done but sits in todo/; move it to done/',
      ]);
    });
  });

  it('rejects an unknown status', () => {
    withTicket('todo', 'review', (cwd) => {
      expect(checkTicketLifecycle('feature/94-two-fixed-roles', cwd)).toEqual([
        expect.stringMatching(/^R15: Ticket 94-two-fixed-roles\.md has unknown status review;/),
      ]);
    });
  });
});

describe('R13 branch name', () => {
  it.each(['feature/102-machine-enforced-agent-rules', 'fix/login', 'chore/deps', 'docs/adr-0024', 'hotfix/fix-checkout'])('accepts %s', (branch) => {
    expect(checkBranchName(branch)).toEqual([]);
  });

  it.each(['dev', 'release/1-0', 'feature/Bad_Name', 'feature/trailing-', 'feat/login'])('rejects %s', (branch) => {
    expect(checkBranchName(branch)).toEqual([expect.stringMatching(/^R13: invalid branch name/)]);
  });

  it('uses the same regex as .husky/pre-push', () => {
    const prePush = readFileSync(join(import.meta.dirname, '..', '.husky', 'pre-push'), 'utf8');
    const prePushRegex = /grep -Eq '([^']+)'/.exec(prePush)?.[1];
    expect(prePushRegex).toBeDefined();
    expect(new RegExp(prePushRegex!).source).toBe(BRANCH_NAME_PATTERN.source);
  });
});

describe('R12 merge commits', () => {
  const repos: string[] = [];
  afterEach(() => repos.splice(0).forEach((repo) => rmSync(repo, { recursive: true, force: true })));

  function repo(): { cwd: string; git: (...args: string[]) => string } {
    const cwd = mkdtempSync(join(tmpdir(), 'pr-policy-'));
    repos.push(cwd);
    const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];
    const git = (...args: string[]): string => execFileSync('git', [...identity, ...args], { cwd, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'dev');
    git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'base');
    return { cwd, git };
  }

  it('accepts a rebased, linear branch', () => {
    const { cwd, git } = repo();
    const base = git('rev-parse', 'HEAD');
    git('switch', '-q', '-c', 'feature/linear');
    git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'feat: one');
    git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'feat: two');
    expect(checkNoMergeCommits(base, git('rev-parse', 'HEAD'), cwd)).toEqual([]);
  });

  it('rejects a branch that merged dev in', () => {
    const { cwd, git } = repo();
    const base = git('rev-parse', 'HEAD');
    git('switch', '-q', '-c', 'feature/merged');
    git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'feat: work');
    git('switch', '-q', 'dev');
    git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'fix: on dev');
    git('switch', '-q', 'feature/merged');
    git('merge', '-q', '--no-ff', '--no-edit', '--no-verify', 'dev');
    const errors = checkNoMergeCommits(base, git('rev-parse', 'HEAD'), cwd);
    expect(errors).toEqual([expect.stringMatching(/^R12: merge commit not allowed, rebase instead: [0-9a-f]+ Merge branch 'dev'/)]);
  });
});
