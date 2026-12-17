import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { assertGarmentGender, assertGarmentState } from '#src/modules/catalog/product/models/product-garment.rules.js';
import { Fit, GarmentType, Gender, ProductStatus } from '#src/modules/catalog/product/models/product.model.js';

const state = (over: Partial<Parameters<typeof assertGarmentState>[0]>) =>
  assertGarmentState({ garmentType: null, fit: null, gender: 'MEN', status: 'DRAFT', ...over });

describe('product garment rules (BR-CAT-22)', () => {
  describe('gender', () => {
    it.each(Object.values(GarmentType).flatMap((garmentType) => Object.values(Gender).map((gender) => [garmentType, gender] as const)))(
      'BR-CAT-22: %s with %s [TC-GARMENT-002]',
      (garmentType, gender) => {
        const call = () => assertGarmentGender({ garmentType, gender });
        if (gender === 'MEN' || gender === 'WOMEN') expect(call).not.toThrow();
        else expect(call).toThrow(InvalidInputError);
      },
    );

    it.each(Object.values(Gender))('BR-CAT-22: no garment type accepts gender %s [TC-GARMENT-001]', (gender) => {
      expect(() => assertGarmentGender({ garmentType: null, gender })).not.toThrow();
    });
  });

  describe('publishable', () => {
    const cases = Object.values(GarmentType).flatMap((garmentType) =>
      Object.values(ProductStatus).flatMap((status) => [null, ...Object.values(Fit)].map((fit) => ({ garmentType, status, fit }))),
    );
    it.each(cases)('BR-CAT-22: $garmentType fit=$fit $status [TC-GARMENT-004]', ({ garmentType, status, fit }) => {
      const rejected = status === 'ACTIVE' && garmentType !== 'SUIT' && fit === null;
      const call = () => state({ garmentType, status, fit });
      if (rejected) expect(call).toThrow(InvalidInputError);
      else expect(call).not.toThrow();
    });

    it('BR-CAT-22: a product without garment type needs no fit to be ACTIVE [TC-GARMENT-004]', () => {
      expect(() => state({ status: 'ACTIVE' })).not.toThrow();
    });
  });
});
