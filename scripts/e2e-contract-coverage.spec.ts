import { describe, expect, it } from 'vitest';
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
    expect(toExpressRoute('/api/v1/products/{id}/variants/{variantId}')).toBe(
      '/api/v1/products/:id/variants/:variantId',
    );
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
