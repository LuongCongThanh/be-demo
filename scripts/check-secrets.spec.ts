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
});
