import type { GarmentType } from '#src/modules/catalog/product/models/product.model.js';

/** Cùng giá trị và thứ tự với enum Prisma `BodyMeasurement` (`data/prisma-size-chart.repository.ts` kiểm lúc biên dịch). */
export const BodyMeasurement = {
  CHEST: 'CHEST',
  WAIST: 'WAIST',
  HIP: 'HIP',
  SHOULDER_WIDTH: 'SHOULDER_WIDTH',
  SLEEVE_LENGTH: 'SLEEVE_LENGTH',
  INSEAM: 'INSEAM',
  NECK: 'NECK',
} as const;
export type BodyMeasurement = (typeof BodyMeasurement)[keyof typeof BodyMeasurement];

/** Bộ vest không có bảng riêng: dùng bảng của từng món (BR-CAT-23). */
export type ChartGarmentType = Exclude<GarmentType, 'SUIT'>;
export const CHART_GENDERS = ['MEN', 'WOMEN'] as const;
export type ChartGender = (typeof CHART_GENDERS)[number];

/** Cột cố định theo Loại trang phục, Nam và Nữ cùng cột (BR-CAT-23). */
export const SIZE_CHART_COLUMNS: Record<ChartGarmentType, readonly BodyMeasurement[]> = {
  JACKET: ['CHEST', 'WAIST', 'SHOULDER_WIDTH', 'SLEEVE_LENGTH'],
  TROUSERS: ['WAIST', 'HIP', 'INSEAM'],
  WAISTCOAT: ['CHEST', 'WAIST'],
  SHIRT: ['NECK', 'CHEST', 'WAIST', 'SLEEVE_LENGTH'],
};
export const CHART_GARMENT_TYPES = Object.keys(SIZE_CHART_COLUMNS) as ChartGarmentType[];

export interface SizeChartKey {
  garmentType: ChartGarmentType;
  gender: ChartGender;
}

/** Một ô lưu trong DB: giá trị theo mm. */
export interface SizeChartCell {
  sizeId: string;
  measurement: BodyMeasurement;
  valueMm: number;
}

/** Một hàng trả ra: giá trị theo cm. */
export interface SizeChartRow {
  sizeId: string;
  code: string;
  name: string;
  isHidden: boolean;
  values: Partial<Record<BodyMeasurement, number>>;
}

export interface SizeChart extends SizeChartKey {
  columns: readonly BodyMeasurement[];
  rows: SizeChartRow[];
}
