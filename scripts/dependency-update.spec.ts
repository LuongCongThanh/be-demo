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
    expect(isDependencyUpdate({ title: 'anything', actor: 'someone', headRef: 'dependabot/npm_and_yarn/x' })).toBe(
      true,
    );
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
    for (const title of [
      'feat(cart): declare a header',
      'chore: update deps notes',
      'docs(deps): explain pinning',
      'fix(depsolver): x',
    ])
      expect(isDependencyUpdate({ title, actor: 'someone', headRef: 'feature/x' })).toBe(false);
  });
});
