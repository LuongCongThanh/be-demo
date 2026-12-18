import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { assertGarmentGender } from '#src/modules/catalog/product/models/product-garment.rules.js';
import { GarmentType, Gender } from '#src/modules/catalog/product/models/product.model.js';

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
});
