import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CART_SESSION_HEADER } from '#src/modules/cart/storefront/controllers/cart-session.decorator.js';

// The published contract (CI checks it matches the code) must declare the guest cart header, so consumers
// generate it instead of guessing it (BR-CRT-01, BR-CRT-02).
type Operation = { parameters?: { in: string; name: string; required?: boolean }[] };
const contract = JSON.parse(
  readFileSync(new URL('../../../../../docs/openapi/openapi.json', import.meta.url), 'utf8'),
) as {
  paths: Record<string, Record<string, Operation>>;
};
const header = (path: string, method: string) =>
  contract.paths[path][method].parameters?.find((p) => p.in === 'header' && p.name === CART_SESSION_HEADER);

describe('X-Cart-Session in the API Contract', () => {
  it.each([
    ['/api/v1/cart', 'get'],
    ['/api/v1/cart/items', 'post'],
    ['/api/v1/cart/items/{itemId}', 'patch'],
    ['/api/v1/cart/items/{itemId}', 'delete'],
  ])('%s %s declares the header as optional', (path, method) => {
    expect(header(path, method)).toMatchObject({ required: false });
  });

  it('POST /cart/merge requires the header and documents the 400 without it', () => {
    expect(header('/api/v1/cart/merge', 'post')).toMatchObject({ required: true });
    expect(contract.paths['/api/v1/cart/merge'].post).toMatchObject({ responses: { '201': {}, '400': {} } });
  });

  it('Customer cart routes do not take the header', () => {
    expect(header('/api/v1/cart/me', 'get')).toBeUndefined();
    expect(header('/api/v1/cart/me/items', 'post')).toBeUndefined();
  });

  it('the guest cart response documents sessionId', () => {
    const schema = (
      contract as unknown as { components: { schemas: Record<string, { properties: Record<string, unknown> }> } }
    ).components.schemas.CartResponseDto;
    expect(schema.properties).toHaveProperty('sessionId');
  });
});
