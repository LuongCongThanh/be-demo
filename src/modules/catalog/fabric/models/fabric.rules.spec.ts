import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { assertFabricSpecs, assertSelectableColor } from '#src/modules/catalog/fabric/models/fabric.rules.js';

describe('fabric rules (BR-CAT-24.1)', () => {
  it.each([80, 250])('BR-CAT-24.1: Super %i is accepted [TC-FAB-001]', (superGrade) => {
    expect(() => assertFabricSpecs({ superGrade, weightGramsPerMeter: 280 })).not.toThrow();
  });

  it.each([79, 251])('BR-CAT-24.1: Super %i is 400 [TC-FAB-001]', (superGrade) => {
    expect(() => assertFabricSpecs({ superGrade, weightGramsPerMeter: 280 })).toThrow(InvalidInputError);
  });

  it('BR-CAT-24.1: Super may be left out for a fabric that is not wool [TC-FAB-001]', () => {
    expect(() => assertFabricSpecs({ superGrade: null, weightGramsPerMeter: 1 })).not.toThrow();
  });

  it('BR-CAT-24.1: a weight of 0 grams per metre is 400 and 1 is accepted [TC-FAB-001]', () => {
    expect(() => assertFabricSpecs({ weightGramsPerMeter: 0 })).toThrow(InvalidInputError);
    expect(() => assertFabricSpecs({ weightGramsPerMeter: 1 })).not.toThrow();
  });

  it('BR-CAT-11: a fabric takes a visible color of the palette; hidden or unknown is 400 [TC-FAB-001]', () => {
    expect(() => assertSelectableColor({ isHidden: false })).not.toThrow();
    expect(() => assertSelectableColor({ isHidden: true })).toThrow(InvalidInputError);
    expect(() => assertSelectableColor(null)).toThrow(InvalidInputError);
  });
});
