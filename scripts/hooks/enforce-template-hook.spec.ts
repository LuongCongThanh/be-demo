import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
// The bash the registered hooks use: Git Bash on Windows, never WSL's bash.exe.
const { resolveBash } = createRequire(import.meta.url)('./run-hook.cjs') as {
  resolveBash: () => string | null;
};
const bash = resolveBash() ?? 'bash';

function runHook(hookPath: string, payload: unknown) {
  return spawnSync(bash, [resolve(repoRoot, hookPath)], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...process.env, SKIP_PR_VERIFY: '1' },
    input: JSON.stringify(payload),
  });
}

function copilotPayload(command: string) {
  return {
    sessionId: 'test',
    cwd: repoRoot,
    toolCalls: [{ id: 'test-call', name: 'bash', args: { command } }],
  };
}

describe('Copilot-compatible command hooks', () => {
  it('accepts a Claude tool_input command payload', () => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', {
      tool_input: { command: 'git status --short --branch' },
    });

    expect(result.status).toBe(0);
    expect(result.stderr).not.toContain('No Bash command');
  });

  it('fails closed for a whitespace-only Claude tool_input command', () => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', { tool_input: { command: '   ' } });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('No Bash command');
  });

  it('fails closed for a whitespace-only Copilot Bash command', () => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', copilotPayload('   '));

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('A Bash tool call is missing its command');
  });

  it.each(['.claude/hooks/enforce-pr-template.sh', '.codex/hooks/enforce-pr-template.sh'])(
    '%s blocks PR creation with an unvalidated stdin body',
    (hookPath) => {
      const result = runHook(hookPath, copilotPayload('cd be-demo && gh pr create --base dev --title "docs: test" --body-file -'));

      expect(result.status).toBe(2);
      expect(result.stderr).toContain('--body-file -');
    },
  );

  it.each([
    'gh pr create -R octo/other-repo --base main --title "Release 1" --body "plain"',
    'cd ../other && gh pr create --repo=octo/other-repo --title "x" --body-file -',
    'gh pr create --repo https://github.com/octo/other-repo.git --title "x" --body "plain"',
  ])('lets a PR for another repository through: %s', (command) => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', copilotPayload(command));

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it.each([
    'gh pr create -R LuongCongThanh/be-demo --base dev --title "docs: x" --body "plain"',
    'gh pr create -R github.com/luongcongthanh/BE-DEMO --base dev --title "docs: x" --body "plain"',
    'gh pr view 1 -R octo/other-repo; gh pr create --base dev --title "docs: x" --body "plain"',
  ])('still checks a PR for this repository: %s', (command) => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', copilotPayload(command));

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Blocked');
  });

  it('accepts a complete template body from a Copilot tool payload', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'pr-template-hook-'));
    const bodyPath = join(tempDir, 'body.md');
    const body = readFileSync(resolve(repoRoot, '.github/pull_request_template.md'), 'utf8')
      .replace('- [ ] docs', '- [x] docs')
      .replace('- [ ] Code review:', '- [x] Code review: 0 findings');

    try {
      writeFileSync(bodyPath, body);
      const result = runHook(
        '.claude/hooks/enforce-pr-template.sh',
        copilotPayload(`gh pr create --base dev --title "docs: test" --body-file "${bodyPath}"`),
      );

      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rejects a code-review outcome misplaced outside Verification', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'pr-template-hook-'));
    const bodyPath = join(tempDir, 'body.md');
    const body = readFileSync(resolve(repoRoot, '.github/pull_request_template.md'), 'utf8')
      .replace('- [ ] docs', '- [x] docs')
      .replace('- [ ] Code review:', '- [ ] Code review:')
      .replace('## 6. Reviewer Notes', '## 6. Reviewer Notes\n\n- [x] Code review: 0 findings');

    try {
      writeFileSync(bodyPath, body);
      const result = runHook(
        '.claude/hooks/enforce-pr-template.sh',
        copilotPayload(`gh pr create --base dev --title "docs: test" --body-file "${bodyPath}"`),
      );

      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/Code review|code-review|Verification/i);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('accepts a CRLF template body', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'pr-template-hook-'));
    const bodyPath = join(tempDir, 'body.md');
    const body = readFileSync(resolve(repoRoot, '.github/pull_request_template.md'), 'utf8')
      .replace('- [ ] docs', '- [x] docs')
      .replace('- [ ] Code review:', '- [x] Code review: 0 findings')
      .replace(/\n/g, '\r\n');

    try {
      writeFileSync(bodyPath, body);
      const result = runHook(
        '.claude/hooks/enforce-pr-template.sh',
        copilotPayload(`gh pr create --base dev --title "docs: test" --body-file "${bodyPath}"`),
      );

      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it.each(['- [ ] Code review: 0 findings', '- [x] Code review: skipped', '- [x] Code review: not run'])(
    'rejects an invalid code-review outcome: %s',
    (outcome) => {
      const tempDir = mkdtempSync(join(tmpdir(), 'pr-template-hook-'));
      const bodyPath = join(tempDir, 'body.md');
      const body = readFileSync(resolve(repoRoot, '.github/pull_request_template.md'), 'utf8')
        .replace('- [ ] docs', '- [x] docs')
        .replace('- [ ] Code review:', outcome);

      try {
        writeFileSync(bodyPath, body);
        const result = runHook(
          '.claude/hooks/enforce-pr-template.sh',
          copilotPayload(`gh pr create --base dev --title "docs: test" --body-file "${bodyPath}"`),
        );

        expect(result.status).toBe(2);
        expect(result.stderr).toMatch(/Code review|code-review/i);
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    },
  );

  it('fails closed when the Copilot Bash payload has no command', () => {
    const result = runHook('.claude/hooks/enforce-pr-template.sh', {
      toolCalls: [{ id: 'test-call', name: 'bash', args: { description: 'missing command' } }],
    });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('could not read the Bash command');
  });

  it('fails closed when the workspace is not the repository root', () => {
    const settingsPath = resolve(repoRoot, '.claude/settings.json');
    const settings: {
      hooks: {
        PreToolUse: Array<{ matcher: string; hooks: Array<{ command: string }> }>;
      };
    } = JSON.parse(readFileSync(settingsPath, 'utf8'));
    const bashHooks = settings.hooks.PreToolUse.find((hook) => hook.matcher === 'Bash');
    const command = bashHooks?.hooks.find((hook) => hook.command.includes('enforce-pr-template.sh'))?.command;
    const tempDir = mkdtempSync(join(tmpdir(), 'hook-workspace-'));

    try {
      expect(command).toBeDefined();
      const result = spawnSync(command ?? '', {
        shell: true,
        cwd: tempDir,
        encoding: 'utf8',
        // A git hook (e.g. pre-push from a linked worktree) exports GIT_DIR, which
        // would make `git rev-parse` succeed outside any repository.
        env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
        input: JSON.stringify(copilotPayload('gh pr create --body-file -')),
      });

      expect(result.status).toBe(2);
      expect(result.stderr).toContain('open the repository root');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it.each(['.claude/hooks/enforce-git-workflow.sh', '.codex/hooks/enforce-git-workflow.sh'])(
    '%s blocks unsafe force pushes from a Copilot tool payload',
    (hookPath) => {
      const result = runHook(hookPath, copilotPayload('git push --force origin docs/test'));

      expect(result.status).toBe(2);
      expect(result.stderr).toContain('--force-with-lease');
    },
  );

  describe('git workflow hook on the dev branch', () => {
    // Pin the branch the hook sees: GIT_DIR points at a throwaway repo on `dev`.
    const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
    const devRepo = mkdtempSync(join(tmpdir(), 'hook-dev-branch-'));
    afterAll(() => rmSync(devRepo, { recursive: true, force: true }));
    spawnSync('git', ['init', '-q', '-b', 'dev', devRepo], { env: gitEnv });
    // An unborn branch has no name for `rev-parse --abbrev-ref HEAD`, so give it a commit.
    spawnSync(
      'git',
      [
        '-C',
        devRepo,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-q',
        '--allow-empty',
        '-m',
        'init',
      ],
      {
        env: gitEnv,
      },
    );
    const onDev = (command: string) =>
      spawnSync(bash, [resolve(repoRoot, '.claude/hooks/enforce-git-workflow.sh')], {
        cwd: repoRoot,
        encoding: 'utf8',
        env: { ...gitEnv, GIT_DIR: join(devRepo, '.git'), GIT_WORK_TREE: repoRoot },
        input: JSON.stringify({ tool_input: { command } }),
      });

    it.each(['git push origin --delete feature/1-merged', 'git push origin v1.2.3', 'git status --short && git worktree list'])(
      'allows %s',
      (command) => {
        expect(onDev(command)).toMatchObject({ status: 0 });
      },
    );

    it.each([
      'git commit -m "x"',
      'git push origin HEAD:dev',
      'git push --no-verify',
      'git worktree add ../x',
      'git worktree list && git worktree remove ../x',
      'git worktree list & git worktree add ../x',
    ])('blocks %s', (command) => {
      expect(onDev(command)).toMatchObject({ status: 2 });
    });
  });

  describe('husky pre-push', () => {
    const zero = '0'.repeat(40);
    const sha = 'a'.repeat(40);
    const prePush = (line: string) =>
      spawnSync(bash, [resolve(repoRoot, '.husky/pre-push')], { cwd: repoRoot, encoding: 'utf8', input: `${line}\n` });

    it('allows deleting a merged remote branch', () => {
      expect(prePush(`(delete) ${zero} refs/heads/feature/1-merged ${sha}`)).toMatchObject({ status: 0 });
    });

    it('blocks deleting a protected branch', () => {
      expect(prePush(`(delete) ${zero} refs/heads/dev ${sha}`)).toMatchObject({ status: 1 });
    });

    it('allows pushing a tag', () => {
      expect(prePush(`refs/tags/v1.2.3 ${sha} refs/tags/v1.2.3 ${zero}`)).toMatchObject({ status: 0 });
    });
  });

  it('names a crashed hook script and its exit code', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hook-crash-'));
    try {
      const script = join(tempDir, 'crash.sh');
      writeFileSync(script, 'echo boom >&2\nexit 7\n');
      const scriptPath = relative(repoRoot, script);
      const result = spawnSync(
        process.execPath,
        ['-e', `require(${JSON.stringify(resolve(repoRoot, 'scripts/hooks/run-hook.cjs'))})(${JSON.stringify(scriptPath)})`],
        {
          cwd: repoRoot,
          encoding: 'utf8',
        },
      );

      expect(result.status).toBe(7);
      expect(result.stderr).toContain('boom');
      expect(result.stderr).toContain(`Hook ${scriptPath} failed with exit code 7`);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('detects PR creation in the Copilot post-tool hook', () => {
    const result = runHook(
      '.claude/hooks/after-pr-create.sh',
      copilotPayload('cd be-demo && gh pr create --base dev --title "docs: test" --body-file /tmp/body.md'),
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('gh pr checks <PR number> --watch');
  });
});
