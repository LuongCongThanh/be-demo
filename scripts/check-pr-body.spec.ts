import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { resolveBash } = createRequire(import.meta.url)('./hooks/run-hook.cjs') as { resolveBash: () => string | null };
const bash = resolveBash() ?? 'bash';
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !['BODY', 'TITLE'].includes(key)));

const GOOD = `# Pull Request

## 1. Type

- [x] chore

## 2. Summary

- **Thay đổi:** sửa script.

## 5. Verification

- [x] Code review: không có phát hiện
`;
const BAD = 'no template here\n';

describe('check-pr-body.sh', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'pr-body-'));
    writeFileSync(join(dir, 'good.md'), GOOD);
    writeFileSync(join(dir, 'bad.md'), BAD);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  // Runs from another folder: the script must find git-policy.mjs by its own location.
  const run = (args: string[], env: Record<string, string> = {}, input = '') =>
    spawnSync(bash, [join(import.meta.dirname, 'check-pr-body.sh').replace(/\\/g, '/'), ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...cleanEnv, ...env },
      input,
    }).status;

  it.each([
    ['a file', (body: 'good' | 'bad') => run([`${body}.md`])],
    ['the BODY variable', (body: 'good' | 'bad') => run([], { BODY: body === 'good' ? GOOD : BAD })],
    ['stdin', (body: 'good' | 'bad') => run([], {}, body === 'good' ? GOOD : BAD)],
  ])('accepts a valid body and rejects an invalid one from %s', (_source, check) => {
    expect(check('good')).toBe(0);
    expect(check('bad')).toBe(1);
  });

  it('compares the ticked Type with TITLE, for each source', () => {
    for (const [TITLE, status] of [
      ['chore(ci): tidy up', 0],
      ['fix(ci): tidy up', 1],
    ] as const) {
      expect(run(['good.md'], { TITLE })).toBe(status);
      expect(run([], { TITLE, BODY: GOOD })).toBe(status);
      expect(run([], { TITLE }, GOOD)).toBe(status);
    }
  });
});
