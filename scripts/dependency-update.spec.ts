import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isDependencyUpdate } from './dependency-update.mjs';

describe('isDependencyUpdate', () => {
  it('recognises a Dependabot PR by its author or branch', () => {
    expect(
      isDependencyUpdate({
        title: 'build(deps): bump the npm-minor-patch group',
        actor: 'dependabot[bot]',
        headRef: 'dependabot/npm_and_yarn/x',
      }),
    ).toBe(true);
    expect(isDependencyUpdate({ title: 'anything', actor: 'someone', headRef: 'dependabot/npm_and_yarn/x' })).toBe(true);
  });

  it('recognises a human dependency bump by its Conventional Commit scope', () => {
    for (const title of [
      'chore(deps): bump nestjs to 11.2',
      'chore(deps-dev): bump vitest',
      'build(deps): update prisma',
      'chore(deps)!: drop node 22',
    ])
      expect(isDependencyUpdate({ title, actor: 'someone', headRef: 'chore/bump' })).toBe(true);
  });

  it('leaves every other PR alone', () => {
    for (const title of ['feat(cart): declare a header', 'chore: update deps notes', 'docs(deps): explain pinning', 'fix(depsolver): x'])
      expect(isDependencyUpdate({ title, actor: 'someone', headRef: 'feature/x' })).toBe(false);
  });

  it('the CLI prints the line contract-guard reads, from the PR_* variables', () => {
    const run = (env: Record<string, string>) =>
      spawnSync(process.execPath, [join(import.meta.dirname, 'dependency-update.mjs')], {
        encoding: 'utf8',
        env: { ...process.env, PR_TITLE: 'feat: x', PR_AUTHOR: 'someone', PR_HEAD_REF: 'feature/x', ...env },
      }).stdout;
    expect(run({})).toBe('dependency=false\n');
    const updates: Record<string, string>[] = [
      { PR_TITLE: 'build(deps): bump x' },
      { PR_AUTHOR: 'dependabot[bot]' },
      { PR_HEAD_REF: 'dependabot/npm/x' },
    ];
    for (const env of updates) {
      expect(run(env)).toBe('dependency=true\n');
    }
  });
});
