import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSecrets } from './check-secrets.js';

const dirs: string[] = [];
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'secret-check-'));
  dirs.push(dir);
  return dir;
}
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('R3 secret checks', () => {
  it('rejects .env files', () => {
    const dir = fixture();
    writeFileSync(join(dir, '.env.production'), 'JWT_ACCESS_SECRET=real-secret');
    expect(checkSecrets(dir)).toContain('R3: environment file must not be committed: .env.production');
  });

  it('allows .env.example', () => {
    const dir = fixture();
    writeFileSync(join(dir, '.env.example'), 'JWT_ACCESS_SECRET=\n');
    expect(checkSecrets(dir)).toEqual([]);
  });

  it('allows .env.test.example but still rejects .env.test', () => {
    const dir = fixture();
    writeFileSync(join(dir, '.env.test.example'), 'JWT_ACCESS_SECRET=\n');
    writeFileSync(join(dir, '.env.test'), 'JWT_ACCESS_SECRET=real\n');
    expect(checkSecrets(dir)).toEqual(['R3: environment file must not be committed: .env.test']);
  });

  it('rejects source logs that expose authorization, passwords, bearer tokens, API keys, or secrets', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'authorization.ts'), 'logger.warn({ authorization: request.headers.authorization });');
    writeFileSync(join(dir, 'password.ts'), 'console.log({ password: dto.password });');
    writeFileSync(join(dir, 'bearer.ts'), "logger.debug('Authorization: Bearer abc.def.ghi');");
    writeFileSync(join(dir, 'api-key.ts'), 'this.logger.error({ apiKey, refreshToken, clientSecret: secret, token: request.body.token });');
    expect(checkSecrets(dir)).toEqual(
      expect.arrayContaining([
        'R3: sensitive value logged: authorization.ts',
        'R3: sensitive value logged: password.ts',
        'R3: sensitive value logged: bearer.ts',
        'R3: sensitive value logged: api-key.ts',
      ]),
    );
  });

  it('allows token variables and explicit placeholders when they are not logged', () => {
    const dir = fixture();
    writeFileSync(
      join(dir, 'token.ts'),
      "const token = '<ACCESS_TOKEN>'; returnToken(token); const apiKey = '<API_KEY>'; logger.debug('Bearer <ACCESS_TOKEN>');",
    );
    expect(checkSecrets(dir)).toEqual([]);
  });

  it('allows a generic token variable and sensitive object fields whose values are placeholders', () => {
    const dir = fixture();
    writeFileSync(
      join(dir, 'placeholders.ts'),
      "const token = 'page-2'; logger.debug(token); logger.info({ authorization: '<AUTHORIZATION>', password: 'your-password', token: '<TOKEN>', apiKey: '${API_KEY}', secret: 'REDACTED' });",
    );
    expect(checkSecrets(dir)).toEqual([]);
  });

  it('detects credentials interpolated into template-literal logs', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'template.ts'), 'logger.warn(`password=${formValue}`); logger.error(`Authorization: Bearer ${authHeader}`);');
    expect(checkSecrets(dir)).toEqual(['R3: sensitive value logged: template.ts']);
  });

  it.each([
    'console.log(accessToken);',
    'logger.info(user.passwordHash);',
    'class A { #password = 1; f() { logger.info(this.#password); } }',
    'logger.error({ apiKey });',
    "logger.info({ 'password': input });",
    "logger.info({ password: 'hunter2' });",
    "logger.info('password=hunter2');",
    "logger.info('login', { user: { token: value } });",
    'this.logger.error(secret);',
  ])('rejects on its own: %s', (code) => {
    const dir = fixture();
    writeFileSync(join(dir, 'a.ts'), code);
    expect(checkSecrets(dir)).toEqual(['R3: sensitive value logged: a.ts']);
  });

  it.each(['log', 'debug', 'info', 'warn', 'error', 'verbose', 'fatal'])('checks logger.%s', (method) => {
    const dir = fixture();
    writeFileSync(join(dir, 'a.ts'), `logger.${method}(accessToken);`);
    expect(checkSecrets(dir)).toEqual(['R3: sensitive value logged: a.ts']);
  });

  it.each(['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'mts', 'cts'])('checks the logs of a .%s file', (extension) => {
    const dir = fixture();
    writeFileSync(join(dir, `a.${extension}`), 'logger.info(accessToken);');
    expect(checkSecrets(dir)).toEqual([`R3: sensitive value logged: a.${extension}`]);
  });

  it.each([
    'logger.info({ page: 1, userId });',
    'client.login({ password });',
    'this.client.info({ password });',
    'hash(password); logger.info(userId);',
  ])('allows: %s', (code) => {
    const dir = fixture();
    writeFileSync(join(dir, 'a.ts'), code);
    expect(checkSecrets(dir)).toEqual([]);
  });

  // Joined at run time: the check also scans this file.
  const realSecrets = [
    ['Google API key', ['AI', 'za', 'a'.repeat(35)].join('')],
    ['GitHub token', ['gh', 'p_', 'a'.repeat(36)].join('')],
    ['sk- key', ['s', 'k-', 'a'.repeat(20)].join('')],
    ['AWS access key', ['AK', 'IA', 'A'.repeat(16)].join('')],
    ...['', 'RSA ', 'EC ', 'OPENSSH '].map((kind) => [`${kind}private key`, ['-----BEGIN ', kind, 'PRIVATE KEY-----'].join('')]),
  ];

  it.each(realSecrets)('rejects a real %s in any file', (_name, secret) => {
    const dir = fixture();
    writeFileSync(join(dir, 'notes.md'), `value: ${secret}\n`);
    expect(checkSecrets(dir)).toEqual(['R3: possible real secret detected: notes.md']);
  });

  it('skips installed packages, build output and git data, at any depth', () => {
    const dir = fixture();
    for (const folder of ['node_modules', 'dist', '.git', 'packages/a/node_modules']) {
      mkdirSync(join(dir, folder), { recursive: true });
      writeFileSync(join(dir, folder, 'a.md'), realSecrets[0][1]);
    }
    expect(checkSecrets(dir)).toEqual([]);
  });

  it('reports an env file only when git tracks it, and never reads a local one', () => {
    const dir = fixture();
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, env });
    git('init', '-q');
    writeFileSync(join(dir, '.env'), realSecrets[0][1]);
    expect(checkSecrets(dir)).toEqual([]);
    git('add', '-f', '.env');
    expect(checkSecrets(dir)).toEqual(['R3: environment file must not be committed: .env']);
  });

  it('the CLI exits 1 and names the file on a finding, 0 otherwise', () => {
    const dir = fixture();
    const run = () => spawnSync(process.execPath, [join(import.meta.dirname, 'check-secrets.ts')], { cwd: dir, encoding: 'utf8' });
    expect(run()).toMatchObject({ status: 0, stdout: expect.stringContaining('passed') });
    writeFileSync(join(dir, 'a.ts'), 'console.log(accessToken);');
    expect(run()).toMatchObject({ status: 1, stderr: expect.stringContaining('R3: sensitive value logged: a.ts\n') });
  });
});
