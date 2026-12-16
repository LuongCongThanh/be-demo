import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { contractOperations, coverage, renderReport, toExpressRoute } from './e2e-contract-coverage.js';

const contract = {
  paths: {
    '/api/v1/cart/items/{itemId}': {
      patch: { operationId: 'Cart_update', tags: ['Cart'] },
      delete: { operationId: 'Cart_remove', tags: ['Cart'] },
      parameters: [],
    },
    '/api/v1/products': { get: { operationId: 'Products_list', tags: ['Products'] } },
    '/api/v1/admin/vouchers': { post: { operationId: 'Vouchers_create', tags: ['Admin Vouchers'] } },
  },
};

describe('e2e contract coverage', () => {
  it('turns `{param}` into the Express `:param` form', () => {
    expect(toExpressRoute('/api/v1/products/{id}/variants/{variantId}')).toBe('/api/v1/products/:id/variants/:variantId');
  });

  it('lists every operation of the contract, ignoring non-method keys', () => {
    expect(contractOperations(contract).map((o) => `${o.method} ${o.route}`)).toEqual([
      'patch /api/v1/cart/items/:itemId',
      'delete /api/v1/cart/items/:itemId',
      'get /api/v1/products',
      'post /api/v1/admin/vouchers',
    ]);
  });

  it('matches by method and route: two methods on one path are counted apart', () => {
    const result = coverage(contract, [{ method: 'patch', route: '/api/v1/cart/items/:itemId', status: 200 }]);
    expect(result.happy.map((o) => o.operationId)).toEqual(['Cart_update']);
    expect(result.missing.map((o) => o.operationId)).toEqual(['Cart_remove', 'Products_list', 'Vouchers_create']);
  });

  it('an operation called only with status >= 400 has no happy path', () => {
    const result = coverage(contract, [
      { method: 'post', route: '/api/v1/admin/vouchers', status: 401 },
      { method: 'post', route: '/api/v1/admin/vouchers', status: 400 },
      { method: 'get', route: '/api/v1/products', status: 404 },
      { method: 'get', route: '/api/v1/products', status: 200 },
    ]);
    expect(result.errorsOnly.map((o) => o.operationId)).toEqual(['Vouchers_create']);
    expect(result.happy.map((o) => o.operationId)).toEqual(['Products_list']);
  });

  it('ignores a recorded route that the contract does not have', () => {
    const result = coverage(contract, [{ method: 'get', route: '/api/v1/health/live', status: 200 }]);
    expect(result.total).toBe(4);
    expect(result.happy).toEqual([]);
  });

  it('renders both tables and the totals', () => {
    const report = renderReport(
      coverage(contract, [
        { method: 'get', route: '/api/v1/products', status: 200 },
        { method: 'post', route: '/api/v1/admin/vouchers', status: 403 },
      ]),
    );
    expect(report).toContain('### Chưa được gọi (2)');
    expect(report).toContain('| `Cart_update` | PATCH | `/api/v1/cart/items/{itemId}` | Cart |');
    expect(report).toContain('### Chỉ có status ≥ 400 (1)');
    expect(report).toContain('| `Vouchers_create` | POST | `/api/v1/admin/vouchers` | Admin Vouchers |');
    expect(report).toContain('1/4 operation có happy path.');
  });
});

describe('CLI', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'e2e-coverage-'));
    for (const path of ['scripts', 'docs/openapi', '.e2e-contract']) mkdirSync(join(root, path), { recursive: true });
    // The script reads the repository it lives in, so a copy reads the fixture.
    copyFileSync(join(import.meta.dirname, 'e2e-contract-coverage.ts'), join(root, 'scripts/e2e-contract-coverage.ts'));
    writeFileSync(join(root, 'docs/openapi/openapi.json'), JSON.stringify({ paths: { '/a': { get: { operationId: 'A' } } } }));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const record = (...statuses: number[]) =>
    writeFileSync(
      join(root, '.e2e-contract/operations.jsonl'),
      statuses.map((status) => `${JSON.stringify({ method: 'GET', route: '/a', status })}\n`).join(''),
    );
  const run = (...args: string[]) => spawnSync(process.execPath, ['scripts/e2e-contract-coverage.ts', ...args], { cwd: root, encoding: 'utf8' });

  it('fails when no e2e run was recorded', () => {
    expect(run()).toMatchObject({ status: 1, stdout: '', stderr: expect.stringContaining('npm run test:e2e') });
  });

  it('only reports a gap by default and fails on it with --strict', () => {
    for (const statuses of [[], [404]]) {
      record(...statuses);
      expect(run()).toMatchObject({ status: 0, stdout: expect.stringContaining('0/1 operation') });
      expect(run('--strict').status).toBe(1);
    }
    record(404, 200);
    expect(run('--strict')).toMatchObject({ status: 0, stdout: expect.stringContaining('1/1 operation') });
  });

  it('appends the report to the --summary file', () => {
    record(200);
    writeFileSync(join(root, 'summary.md'), 'earlier step\n');
    const { stdout } = run('--summary', 'summary.md');
    expect(readFileSync(join(root, 'summary.md'), 'utf8')).toBe(`earlier step\n${stdout}`);
  });
});
