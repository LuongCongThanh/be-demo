import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const { resolveBash } = createRequire(import.meta.url)('./hooks/run-hook.cjs') as { resolveBash: () => string | null };
const bash = resolveBash() ?? 'bash';
// A git hook exports GIT_DIR, and Windows may spell PATH as `Path`: start from neither.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GIT_|GITHUB_|PATH$)/i.test(key)));
const CONTRACT = 'docs/openapi/openapi.json';

// Stands in for the oasdiff binary, which only CI installs: the tests cover what the scripts do with its answer.
const FAKE_OASDIFF = `#!/usr/bin/env bash
echo "$*" >>"$OASDIFF_LOG"
case "$1" in
  diff) exit "\${DIFF_EXIT:-0}" ;;
  breaking) echo "breaking report"; [[ "$*" == *"--fail-on ERR"* ]] && exit "\${BREAKING_EXIT:-0}"; exit 0 ;;
  changelog) echo "changelog report" ;;
esac
`;

describe('scripts that compare the API Contract', () => {
  let repo: string;

  const git = (...args: string[]) => {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...cleanEnv, PATH: process.env.PATH },
    });
    if (result.status !== 0) throw new Error(result.stderr);
  };
  const writeContract = (text: string) => writeFileSync(join(repo, CONTRACT), text);
  const run = (script: string, args: string[] = [], env: Record<string, string> = {}) =>
    spawnSync(bash, [`scripts/${script}`, ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...cleanEnv, PATH: `${join(repo, 'bin')}${delimiter}${process.env.PATH}`, OASDIFF_LOG: 'oasdiff.log', ...env },
    });
  const oasdiffCalls = () => (existsSync(join(repo, 'oasdiff.log')) ? readFileSync(join(repo, 'oasdiff.log'), 'utf8') : '');

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'contract-scripts-'));
    for (const dir of ['bin', 'scripts', 'docs/openapi']) mkdirSync(join(repo, dir), { recursive: true });
    for (const name of ['next-contract-version.sh', 'check-dependency-contract.sh']) {
      copyFileSync(join(import.meta.dirname, name), join(repo, 'scripts', name));
    }
    writeFileSync(join(repo, 'bin/oasdiff'), FAKE_OASDIFF);
    chmodSync(join(repo, 'bin/oasdiff'), 0o755);
    writeContract('{"v":1}\n');
    git('init', '-q', '-b', 'dev');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  describe('next-contract-version.sh', () => {
    const next = (env?: Record<string, string>) => run('next-contract-version.sh', [], env);

    it('starts at 0.1.0 when no contract was published', () => {
      git('tag', 'v9.9.9');
      expect(next()).toMatchObject({ status: 0, stdout: 'openapi-v0.1.0\n' });
    });

    it('prints no tag when the contract equals the latest published one', () => {
      git('tag', 'openapi-v0.7.0');
      expect(next()).toMatchObject({ status: 0, stdout: '' });
      expect(oasdiffCalls()).toBe('');
    });

    it('raises the patch number for a compatible change', () => {
      git('tag', 'openapi-v0.7.3');
      writeContract('{"v":2}\n');
      expect(next()).toMatchObject({ status: 0, stdout: 'openapi-v0.7.4\n' });
    });

    it('raises the minor number and resets the patch for a breaking change', () => {
      git('tag', 'openapi-v0.7.3');
      writeContract('{"v":2}\n');
      expect(next({ BREAKING_EXIT: '1' })).toMatchObject({ status: 0, stdout: 'openapi-v0.8.0\n' });
    });

    it('continues from the highest version, not the last one in text order', () => {
      for (const tag of ['openapi-v0.10.0', 'openapi-v0.9.9', 'openapi-v0.2.0']) git('tag', tag);
      writeContract('{"v":2}\n');
      expect(next().stdout).toBe('openapi-v0.10.1\n');
    });

    it('fails without a tag when oasdiff cannot read the contract, instead of calling it breaking', () => {
      git('tag', 'openapi-v0.7.0');
      writeContract('not json\n');
      const result = next({ DIFF_EXIT: '102', BREAKING_EXIT: '102' });
      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe('');
    });
  });

  describe('check-dependency-contract.sh', () => {
    const check = (...args: string[]) => run('check-dependency-contract.sh', args);

    it('passes when the generated contract equals the one on the base', () => {
      expect(check('dev')).toMatchObject({ status: 0, stdout: expect.stringContaining('unchanged') });
      expect(oasdiffCalls()).toBe('');
    });

    it('fails on any change, even one oasdiff does not call breaking, and adds both reports to the summary', () => {
      writeContract('{"v":2}\n');
      writeFileSync(join(repo, 'summary.md'), 'earlier step\n');
      const result = check('dev', 'summary.md');
      expect(result.status).toBe(1);
      for (const text of [result.stdout, readFileSync(join(repo, 'summary.md'), 'utf8')]) {
        expect(text).toContain('breaking report');
        expect(text).toContain('changelog report');
      }
      expect(readFileSync(join(repo, 'summary.md'), 'utf8')).toMatch(/^earlier step\n/);
    });

    it('fails when the base does not exist or is not given', () => {
      expect(check('origin/missing').status).not.toBe(0);
      expect(check().status).not.toBe(0);
    });
  });
});
