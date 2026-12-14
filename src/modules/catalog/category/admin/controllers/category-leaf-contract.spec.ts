import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The published contract (CI checks it matches the code) must tell clients that products go to leaf
// categories only and that a category holding products cannot get children (BR-CAT leaf-only rule).
type Operation = { responses: Record<string, { description?: string }> };
const contract = JSON.parse(readFileSync(new URL('../../../../../../docs/openapi/openapi.json', import.meta.url), 'utf8')) as {
  paths: Record<string, Record<string, Operation>>;
};
const response = (path: string, method: string, status: string) => contract.paths[path][method].responses[status];

describe('Category leaf-only rule in the API Contract', () => {
  it.each([
    ['/api/v1/admin/products', 'post', '400', /subcategories/],
    ['/api/v1/admin/products/{id}', 'patch', '400', /subcategories/],
    ['/api/v1/admin/categories', 'post', '409', /holds products/],
    ['/api/v1/admin/categories/{id}', 'patch', '409', /holds products/],
  ])('BR-CAT-32: %s %s documents the leaf-only rule on its %s response [TC-CATLEAF-010]', (path, method, status, text) => {
    expect(response(path, method, status)?.description).toMatch(text);
  });
});
