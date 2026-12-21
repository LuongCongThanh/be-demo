import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import {
  assertEnoughImagesToPublish,
  assertOfferingSelected,
  assertPublishable,
  MIN_PUBLISH_IMAGES,
  type PublishState,
  type SuitComponentState,
} from '#src/modules/catalog/product/models/product-offering.rules.js';

const valid: PublishState = {
  status: 'ACTIVE',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  weightGrams: 250,
  garmentType: null,
  fit: null,
  activeVariants: 1,
  visibleFabrics: 0,
  suitComponents: [],
};
const publish = (over: Partial<PublishState>) => () => assertPublishable({ ...valid, ...over });

describe('product offering rules (BR-CAT-20, BR-CAT-22, BR-CAT-28)', () => {
  describe('decision table: ready-to-wear valid x bespoke valid', () => {
    const rtwValid = { readyToWearEnabled: true, weightGrams: 250, activeVariants: 1 };
    const rtwInvalid = { readyToWearEnabled: true, weightGrams: null, activeVariants: 1 };
    const bespokeValid = { bespokeEnabled: true, bespokePriceFrom: 3_500_000n, visibleFabrics: 1 };
    const bespokeInvalid = { bespokeEnabled: true, bespokePriceFrom: null };

    it.each([
      ['valid', 'invalid (off)', rtwValid, { bespokeEnabled: false }, true],
      ['invalid', 'valid', rtwInvalid, bespokeValid, true],
      ['valid', 'valid', rtwValid, bespokeValid, true],
      ['invalid', 'invalid', rtwInvalid, bespokeInvalid, false],
    ])('BR-CAT-20: ready-to-wear %s, bespoke %s [TC-OFFER-005]', (_a, _b, rtw, bespoke, ok) => {
      const call = publish({ ...rtw, ...bespoke });
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(InvalidInputError);
    });

    it('BR-CAT-20: a bespoke-only product needs no variant, weight or fit [TC-OFFER-005]', () => {
      expect(
        publish({ readyToWearEnabled: false, ...bespokeValid, activeVariants: 0, weightGrams: null, garmentType: 'SHIRT', fit: null }),
      ).not.toThrow();
    });
  });

  describe('ready-to-wear conditions', () => {
    it('BR-CAT-20: no active variant is rejected [TC-OFFER-005]', () => {
      expect(publish({ activeVariants: 0 })).toThrow(/active variant/);
    });

    it('BR-CAT-06: missing weight is rejected [TC-OFFER-005]', () => {
      expect(publish({ weightGrams: null })).toThrow(/weight/);
    });

    it.each([
      ['SHIRT', null, false],
      ['SHIRT', 'SLIM', true],
    ] as const)('BR-CAT-22: %s fit=%s ok=%s [TC-OFFER-005]', (garmentType, fit, ok) => {
      const call = publish({ garmentType, fit });
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(/fit/);
    });

    it('BR-CAT-20: a DRAFT or ARCHIVED product is never checked [TC-OFFER-006]', () => {
      expect(publish({ status: 'DRAFT', activeVariants: 0, weightGrams: null })).not.toThrow();
      expect(publish({ status: 'ARCHIVED', activeVariants: 0, weightGrams: null })).not.toThrow();
    });
  });

  describe('decision table: suit ready-to-wear = jacket x trousers (BR-CAT-26.3, BR-CAT-06)', () => {
    const sellable: SuitComponentState = {
      garmentType: 'JACKET',
      status: 'ACTIVE',
      readyToWearEnabled: true,
      weightGrams: 900,
      fit: 'SLIM',
      activeVariants: 1,
    };
    const jacket = sellable;
    const trousers: SuitComponentState = { ...sellable, garmentType: 'TROUSERS' };
    // Bộ vest: không Biến thể, không cân nặng, không Phom; chỉ các món quyết định.
    const suit = (suitComponents: SuitComponentState[]) =>
      publish({ garmentType: 'SUIT', fit: null, weightGrams: null, activeVariants: 0, suitComponents });

    it('BR-CAT-26.3: an ACTIVE valid jacket and trousers make it valid without weight or variants [TC-SUIT-004]', () => {
      expect(suit([jacket, trousers])).not.toThrow();
    });

    it.each([
      ['missing', [trousers], /a linked JACKET/],
      ['a draft trousers', [jacket, { ...trousers, status: 'DRAFT' }], /an ACTIVE TROUSERS with valid ready-to-wear/],
      ['a jacket with ready-to-wear off', [{ ...jacket, readyToWearEnabled: false }, trousers], /an ACTIVE JACKET/],
      ['a jacket without active variant', [{ ...jacket, activeVariants: 0 }, trousers], /an ACTIVE JACKET/],
      ['a trousers without fit', [jacket, { ...trousers, fit: null }], /an ACTIVE TROUSERS/],
    ] as const)('BR-CAT-26.3: %s makes it invalid [TC-SUIT-004]', (_label, components, message) => {
      expect(suit([...components])).toThrow(message);
    });

    it('BR-CAT-26.3, Q4: an archived waistcoat does not matter [TC-SUIT-005]', () => {
      expect(suit([jacket, trousers, { ...sellable, garmentType: 'WAISTCOAT', status: 'ARCHIVED' }])).not.toThrow();
    });

    it('BR-CAT-20.4: a suit without components stays valid through bespoke [TC-SUIT-006]', () => {
      const call = () =>
        assertPublishable({
          ...valid,
          garmentType: 'SUIT',
          weightGrams: null,
          activeVariants: 0,
          bespokeEnabled: true,
          bespokePriceFrom: 1n,
          visibleFabrics: 1,
        });
      expect(call).not.toThrow();
    });
  });

  describe('bespoke conditions', () => {
    it('BR-CAT-21: bespoke on without priceFrom is not valid by itself [TC-OFFER-005]', () => {
      expect(publish({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: null, visibleFabrics: 1 })).toThrow(/price from/i);
    });
  });

  describe('decision table: priceFrom x visible fabric x ready-to-wear (BR-CAT-20.3)', () => {
    const bespokeOnly = { readyToWearEnabled: false, bespokeEnabled: true, activeVariants: 0, weightGrams: null };
    it.each([
      ['set', 1, 'off', bespokeOnly, true],
      ['set', 0, 'off', bespokeOnly, false],
      ['missing', 1, 'off', bespokeOnly, false],
      ['set', 0, 'valid', { readyToWearEnabled: true, bespokeEnabled: true }, true],
    ] as const)('BR-CAT-20.3: priceFrom %s, %i visible fabrics, ready-to-wear %s [TC-FAB-007]', (price, visibleFabrics, _rtw, base, ok) => {
      const call = publish({ ...base, bespokePriceFrom: price === 'set' ? 3_500_000n : null, visibleFabrics });
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(InvalidInputError);
    });

    it('BR-CAT-20.3: the reason names the missing visible fabric [TC-FAB-007]', () => {
      expect(publish({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 1n, visibleFabrics: 0 })).toThrow(/visible fabric/);
    });

    it('BR-CAT-28.2: a DRAFT bespoke product without fabrics is never checked [TC-FAB-008]', () => {
      expect(publish({ status: 'DRAFT', readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: null, visibleFabrics: 0 })).not.toThrow();
    });
  });

  describe('offering selected (Q3)', () => {
    it.each([
      [true, false, true],
      [false, true, true],
      [true, true, true],
      [false, false, false],
    ])('BR-CAT-01: readyToWear=%s bespoke=%s ok=%s [TC-OFFER-006]', (readyToWearEnabled, bespokeEnabled, ok) => {
      const call = () => assertOfferingSelected({ readyToWearEnabled, bespokeEnabled });
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(InvalidInputError);
    });
  });

  describe('image count (BR-CAT-29)', () => {
    it.each([
      [0, false],
      [1, false],
      [MIN_PUBLISH_IMAGES - 1, false],
      [MIN_PUBLISH_IMAGES, true],
      [4, true],
    ])('BR-CAT-29.1: %s images ok=%s [TC-OFFER-007]', (count, ok) => {
      const call = () => assertEnoughImagesToPublish(count);
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(InvalidInputError);
    });
  });
});
