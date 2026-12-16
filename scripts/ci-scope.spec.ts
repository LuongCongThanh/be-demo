import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const { resolveBash } = createRequire(import.meta.url)('./hooks/run-hook.cjs') as { resolveBash: () => string | null };
const bash = resolveBash() ?? 'bash';
// A git hook exports GIT_DIR, and CI exports the variables under test: start from neither.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GIT_|GITHUB_)/.test(key)));

describe('ci-scope.sh', () => {
  let repo: string;

  const git = (...args: string[]) => {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: cleanEnv,
    });
    if (result.status !== 0) throw new Error(result.stderr);
  };
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const commit = (...paths: string[]) => {
    for (const path of paths) write(path, `changed ${path}\n`);
    git('add', '-A');
    git('commit', '-q', '-m', 'change');
  };
  const run = (env: Record<string, string>) =>
    spawnSync(bash, ['scripts/ci-scope.sh'], { cwd: repo, encoding: 'utf8', env: { ...cleanEnv, ...env } });
  const pullRequest = (base = 'dev') => run({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: base });

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'ci-scope-'));
    mkdirSync(join(repo, 'scripts'));
    for (const name of ['ci-scope.sh', 'git-policy.mjs']) copyFileSync(join(import.meta.dirname, name), join(repo, 'scripts', name));
    git('init', '-q', '-b', 'dev');
    write('src/a.ts', 'export const a = 1;\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    for (const base of ['dev', 'main', 'feature/below']) git('update-ref', `refs/remotes/origin/${base}`, 'HEAD');
    git('switch', '-q', '-c', 'docs/x');
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it.each(['dev', 'main'])('classifies the files of a pull request into %s', (base) => {
    commit('docs/a.md');
    expect(pullRequest(base)).toMatchObject({ status: 0, stdout: 'types=false\napp=false\ncode=false\ntooling=false\n' });
  });

  it('counts the old path of a moved file', () => {
    git('mv', 'src/a.ts', 'a.md');
    git('commit', '-q', '-m', 'move');
    expect(pullRequest().stdout).toContain('code=true');
  });

  it('prints nothing on a push, so every job runs', () => {
    commit('docs/a.md');
    expect(run({ GITHUB_EVENT_NAME: 'push', GITHUB_BASE_REF: '' })).toMatchObject({ status: 0, stdout: '' });
  });

  it('prints nothing for a pull request stacked on another branch', () => {
    commit('docs/a.md');
    expect(pullRequest('feature/below')).toMatchObject({ status: 0, stdout: '' });
  });

  it.each(['scripts/git-policy.mjs', 'scripts/ci-scope.sh'])('prints nothing when %s, part of the classification, changes', (path) => {
    const source = join(repo, path);
    copyFileSync(join(import.meta.dirname, path.replace('scripts/', '')), source);
    writeFileSync(source, '\n', { flag: 'a' });
    git('commit', '-q', '-am', 'change the classification');
    expect(pullRequest()).toMatchObject({ status: 0, stdout: '' });
  });

  it('fails when the base branch is missing instead of reporting an empty scope', () => {
    git('update-ref', '-d', 'refs/remotes/origin/dev');
    commit('docs/a.md');
    expect(pullRequest().status).not.toBe(0);
  });
});
