import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import {
  assertEnoughImagesToPublish,
  assertOfferingSelected,
  assertPublishable,
  MIN_PUBLISH_IMAGES,
  type PublishState,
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
};
const publish = (over: Partial<PublishState>) => () => assertPublishable({ ...valid, ...over });

describe('product offering rules (BR-CAT-20, BR-CAT-22, BR-CAT-28)', () => {
  describe('decision table: ready-to-wear valid x bespoke valid', () => {
    const rtwValid = { readyToWearEnabled: true, weightGrams: 250, activeVariants: 1 };
    const rtwInvalid = { readyToWearEnabled: true, weightGrams: null, activeVariants: 1 };
    const bespokeValid = { bespokeEnabled: true, bespokePriceFrom: 3_500_000n };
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
      ['SUIT', null, true],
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

  describe('bespoke conditions', () => {
    it('BR-CAT-21: bespoke on without priceFrom is not valid by itself [TC-OFFER-005]', () => {
      expect(publish({ readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: null })).toThrow(/price from/i);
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
    ])('BR-CAT-29: %s images ok=%s [TC-OFFER-007]', (count, ok) => {
      const call = () => assertEnoughImagesToPublish(count);
      if (ok) expect(call).not.toThrow();
      else expect(call).toThrow(InvalidInputError);
    });
  });
});
