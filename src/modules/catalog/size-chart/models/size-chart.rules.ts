import { InvalidInputError } from '#src/common/errors/business-errors.js';
import {
  CHART_GARMENT_TYPES,
  CHART_GENDERS,
  SIZE_CHART_COLUMNS,
  type BodyMeasurement,
  type ChartGarmentType,
  type ChartGender,
  type SizeChartKey,
} from '#src/modules/catalog/size-chart/models/size-chart.model.js';

/** Trần chống tràn `int`; không số đo cơ thể nào tới 10 m. */
const MAX_CM = 1000;

/** BR-CAT-23: cặp Loại trang phục × Giới tính này có Bảng số đo (Bộ vest, không có Loại trang phục, KIDS, UNISEX thì không). */
export function isChartKey(key: { garmentType: string | null; gender: string }): key is SizeChartKey {
  return CHART_GARMENT_TYPES.includes(key.garmentType as ChartGarmentType) && CHART_GENDERS.includes(key.gender as ChartGender);
}

/** BR-CAT-23: mỗi cặp Loại trang phục × Giới tính (Nam, Nữ) một bảng, trừ Bộ vest. */
export function assertChartKey(garmentType: string, gender: string): SizeChartKey {
  if (!CHART_GARMENT_TYPES.includes(garmentType as ChartGarmentType)) {
    throw new InvalidInputError(`Garment type ${garmentType} has no size chart; use one of ${CHART_GARMENT_TYPES.join(', ')}`);
  }
  if (!CHART_GENDERS.includes(gender as ChartGender)) {
    throw new InvalidInputError(`Size charts exist for gender MEN or WOMEN only, not ${gender}`);
  }
  return { garmentType: garmentType as ChartGarmentType, gender: gender as ChartGender };
}

/**
 * BR-CAT-23: một hàng phải có đúng các cột của Loại trang phục, mỗi giá trị cm dương, bội 0,5.
 * Trả các ô theo mm, theo thứ tự cột.
 */
export function toRowCells(garmentType: ChartGarmentType, values: Record<string, unknown>): { measurement: BodyMeasurement; valueMm: number }[] {
  const columns = SIZE_CHART_COLUMNS[garmentType];
  const extra = Object.keys(values).filter((key) => !columns.includes(key as BodyMeasurement));
  if (extra.length > 0) {
    throw new InvalidInputError(`Columns ${extra.join(', ')} are not part of the ${garmentType} size chart`);
  }
  const missing = columns.filter((column) => values[column] === undefined);
  if (missing.length > 0) {
    throw new InvalidInputError(`The ${garmentType} size chart row needs columns ${missing.join(', ')}`);
  }
  return columns.map((measurement) => ({ measurement, valueMm: toMm(measurement, values[measurement]) }));
}

function toMm(measurement: BodyMeasurement, value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value * 2) || value <= 0 || value > MAX_CM) {
    throw new InvalidInputError(`${measurement} must be a positive number of cm in steps of 0.5, at most ${MAX_CM}`);
  }
  return Math.round(value * 10);
}

export function mmToCm(valueMm: number): number {
  return valueMm / 10;
}
