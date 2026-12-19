import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { assertSuitComponents, sumSuitStats, type SuitCandidate } from '#src/modules/catalog/product/models/suit.rules.js';

const suit = { garmentType: 'SUIT', gender: 'MEN' } as const;
const jacket: SuitCandidate = { id: 'j', garmentType: 'JACKET', gender: 'MEN' };
const trousers: SuitCandidate = { id: 't', garmentType: 'TROUSERS', gender: 'MEN' };
const waistcoat: SuitCandidate = { id: 'w', garmentType: 'WAISTCOAT', gender: 'MEN' };
const check =
  (ids: string[], found: SuitCandidate[], target: { garmentType: SuitCandidate['garmentType']; gender: SuitCandidate['gender'] } = suit) =>
  () =>
    assertSuitComponents(target, ids, found);

describe('suit rules (BR-CAT-26)', () => {
  describe('links: garment type x slot taken x gender', () => {
    it('BR-CAT-26.2: one jacket, one trousers and one waistcoat of the suit gender are linked by garment type [TC-SUIT-001]', () => {
      expect(assertSuitComponents(suit, ['j', 't', 'w'], [jacket, trousers, waistcoat])).toEqual([
        { garmentType: 'JACKET', productId: 'j' },
        { garmentType: 'TROUSERS', productId: 't' },
        { garmentType: 'WAISTCOAT', productId: 'w' },
      ]);
    });

    it('BR-CAT-28.2: a draft may link only some components, or none [TC-SUIT-004]', () => {
      expect(assertSuitComponents(suit, ['j'], [jacket])).toEqual([{ garmentType: 'JACKET', productId: 'j' }]);
      expect(assertSuitComponents(suit, [], [])).toEqual([]);
    });

    it.each([
      ['a shirt', { ...jacket, id: 's', garmentType: 'SHIRT' }, /garment type SHIRT/],
      ['another suit', { ...jacket, id: 's', garmentType: 'SUIT' }, /garment type SUIT/],
      ['a product without garment type', { ...jacket, id: 's', garmentType: null }, /garment type none/],
    ] as const)('BR-CAT-26.2: %s is the wrong type [TC-SUIT-002]', (_label, candidate, message) => {
      expect(check(['s'], [candidate])).toThrow(message);
    });

    it('BR-CAT-26.2: a second jacket is the wrong count [TC-SUIT-002]', () => {
      expect(check(['j', 'j2'], [jacket, { ...jacket, id: 'j2' }])).toThrow(/at most one JACKET/);
    });

    it('BR-CAT-26.2: a component of another gender is rejected [TC-SUIT-002]', () => {
      expect(check(['t'], [{ ...trousers, gender: 'WOMEN' }])).toThrow(/gender WOMEN/);
    });

    it('an unknown product id is rejected [TC-SUIT-002]', () => {
      expect(check(['j', 'x'], [jacket])).toThrow(/Unknown product: x/);
    });

    it('BR-CAT-26.1: only a suit links components [TC-SUIT-002]', () => {
      expect(check(['t'], [trousers], { garmentType: 'JACKET', gender: 'MEN' })).toThrow(InvalidInputError);
    });
  });

  describe('storefront price of the suit (BR-CAT-26.4)', () => {
    it('BR-CAT-26.4: sums the lowest and the highest price of each component; in stock only when every component is [TC-SUIT-007]', () => {
      expect(
        sumSuitStats([
          { prices: [3_000_000, 3_500_000], inStock: true },
          { prices: [1_200_000], inStock: true },
        ]),
      ).toEqual({ prices: [4_200_000, 4_700_000], inStock: true });
      expect(
        sumSuitStats([
          { prices: [1], inStock: true },
          { prices: [2], inStock: false },
        ]).inStock,
      ).toBe(false);
    });

    it('BR-CAT-26.4: no component on sale gives no price [TC-SUIT-007]', () => {
      expect(sumSuitStats([])).toEqual({ prices: [], inStock: false });
    });
  });
});
