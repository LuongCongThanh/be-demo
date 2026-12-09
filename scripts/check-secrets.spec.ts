import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
});
