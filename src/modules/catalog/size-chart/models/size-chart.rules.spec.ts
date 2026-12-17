import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { assertChartKey, isChartKey, toRowCells } from '#src/modules/catalog/size-chart/models/size-chart.rules.js';

const JACKET_ROW = { CHEST: 96.5, WAIST: 82, SHOULDER_WIDTH: 45, SLEEVE_LENGTH: 63.5 };

describe('size chart rules (BR-CAT-23)', () => {
  describe('chart key', () => {
    it.each(['JACKET', 'TROUSERS', 'WAISTCOAT', 'SHIRT'])('BR-CAT-23: %s has a chart for MEN and WOMEN [TC-SIZECHART-001]', (garmentType) => {
      expect(assertChartKey(garmentType, 'MEN')).toEqual({ garmentType, gender: 'MEN' });
      expect(assertChartKey(garmentType, 'WOMEN')).toEqual({ garmentType, gender: 'WOMEN' });
    });

    it('BR-CAT-23: SUIT has no chart of its own [TC-SIZECHART-003]', () => {
      expect(() => assertChartKey('SUIT', 'MEN')).toThrow(InvalidInputError);
    });

    it.each(['KIDS', 'UNISEX', 'men'])('BR-CAT-23: gender %s has no chart [TC-SIZECHART-003]', (gender) => {
      expect(() => assertChartKey('JACKET', gender)).toThrow(InvalidInputError);
    });

    it('BR-CAT-23: an unknown garment type has no chart [TC-SIZECHART-003]', () => {
      expect(() => assertChartKey('COAT', 'MEN')).toThrow(InvalidInputError);
    });

    it('BR-CAT-23: only a chart garment type with gender MEN or WOMEN is a chart key [TC-SIZECHART-006]', () => {
      expect(isChartKey({ garmentType: 'JACKET', gender: 'WOMEN' })).toBe(true);
      expect(isChartKey({ garmentType: 'SUIT', gender: 'MEN' })).toBe(false);
      expect(isChartKey({ garmentType: null, gender: 'MEN' })).toBe(false);
      expect(isChartKey({ garmentType: 'SHIRT', gender: 'UNISEX' })).toBe(false);
    });
  });

  describe('row values', () => {
    it('BR-CAT-23: cm values become mm cells in the column order [TC-SIZECHART-001]', () => {
      expect(toRowCells('JACKET', JACKET_ROW)).toEqual([
        { measurement: 'CHEST', valueMm: 965 },
        { measurement: 'WAIST', valueMm: 820 },
        { measurement: 'SHOULDER_WIDTH', valueMm: 450 },
        { measurement: 'SLEEVE_LENGTH', valueMm: 635 },
      ]);
      expect(toRowCells('TROUSERS', { WAIST: 80, HIP: 98.5, INSEAM: 81 })).toHaveLength(3);
      expect(toRowCells('WAISTCOAT', { CHEST: 92, WAIST: 80 })).toHaveLength(2);
      expect(toRowCells('SHIRT', { NECK: 39.5, CHEST: 100, WAIST: 88, SLEEVE_LENGTH: 64 })).toHaveLength(4);
    });

    it.each([96.3, 0, -1, 0.25, Number.NaN])('BR-CAT-23: value %s is not a positive multiple of 0.5 cm [TC-SIZECHART-003]', (value) => {
      expect(() => toRowCells('JACKET', { ...JACKET_ROW, CHEST: value })).toThrow(InvalidInputError);
    });

    it('BR-CAT-23: a value above the 1000 cm cap is rejected, 1000 cm is kept [TC-SIZECHART-003]', () => {
      expect(() => toRowCells('JACKET', { ...JACKET_ROW, CHEST: 1000.5 })).toThrow(/at most 1000/);
      expect(toRowCells('JACKET', { ...JACKET_ROW, CHEST: 1000 })[0]).toEqual({ measurement: 'CHEST', valueMm: 10000 });
    });

    it('BR-CAT-23: a value that is not a number is rejected [TC-SIZECHART-003]', () => {
      expect(() => toRowCells('JACKET', { ...JACKET_ROW, CHEST: '96' })).toThrow(InvalidInputError);
    });

    it('BR-CAT-23: a missing column is rejected [TC-SIZECHART-003]', () => {
      const { SLEEVE_LENGTH: _omit, ...missing } = JACKET_ROW;
      expect(() => toRowCells('JACKET', missing)).toThrow(/SLEEVE_LENGTH/);
    });

    it('BR-CAT-23: an extra column is rejected [TC-SIZECHART-003]', () => {
      expect(() => toRowCells('JACKET', { ...JACKET_ROW, HIP: 100 })).toThrow(/HIP/);
    });
  });
});
