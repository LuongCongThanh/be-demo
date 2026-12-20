import { describe, expect, it } from 'vitest';
import { isInStock } from '#src/modules/catalog/product/models/product-search.js';

describe('isInStock (list item)', () => {
  const available = new Set(['jacket-m', 'shirt-l']);

  it.each([
    ['one product, one variant left', [['shirt-s', 'shirt-l']], true],
    ['one product, all sold out', [['shirt-s']], false],
    ['suit, every component has stock', [['jacket-s', 'jacket-m'], ['shirt-l']], true],
    ['suit, trousers sold out', [['jacket-m'], ['trousers-32']], false],
    ['no ready-to-wear on sale', [], false],
  ])('BR-CAT-08: %s -> %s [TC-LIST-004]', (_, groups, expected) => {
    expect(isInStock(groups, available)).toBe(expected);
  });
});
