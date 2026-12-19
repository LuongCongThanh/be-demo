/** Hoa văn của Vải (BR-CAT-24.1, Q3); storefront lọc theo giá trị này. */
export const FabricPattern = { SOLID: 'SOLID', STRIPE: 'STRIPE', CHECK: 'CHECK', HERRINGBONE: 'HERRINGBONE', OTHER: 'OTHER' } as const;
export type FabricPattern = (typeof FabricPattern)[keyof typeof FabricPattern];

/** Mùa của Vải (BR-CAT-24.1, Q3). */
export const FabricSeason = { SPRING_SUMMER: 'SPRING_SUMMER', AUTUMN_WINTER: 'AUTUMN_WINTER', ALL_SEASON: 'ALL_SEASON' } as const;
export type FabricSeason = (typeof FabricSeason)[keyof typeof FabricSeason];

/** Nhãn nguồn: "Có tại tiệm" (`IN_STORE`) hoặc "Đặt từ nhà cung cấp" (`SUPPLIER_ORDER`). */
export const FabricSource = { IN_STORE: 'IN_STORE', SUPPLIER_ORDER: 'SUPPLIER_ORDER' } as const;
export type FabricSource = (typeof FabricSource)[keyof typeof FabricSource];

export interface FabricColor {
  id: string;
  code: string;
  name: string;
  hex: string;
}

/** Vải của May đo (BR-CAT-24). Không có số mét hay định mức (BR-CAT-24.5). */
export interface Fabric {
  id: string;
  code: string;
  name: string;
  composition: string;
  /** Cấp Super của len; `null` với vải không phải len. */
  superGrade: number | null;
  weightGramsPerMeter: number;
  pattern: FabricPattern;
  season: FabricSeason;
  source: FabricSource;
  color: FabricColor;
  imageStorageKey: string | null;
  isHidden: boolean;
}

export interface NewFabric {
  code: string;
  name: string;
  composition: string;
  superGrade?: number | null;
  weightGramsPerMeter: number;
  pattern: FabricPattern;
  season: FabricSeason;
  source: FabricSource;
  colorId: string;
  isHidden?: boolean;
}

/** `code` không đổi được: storefront tham chiếu theo mã. */
export type FabricChanges = Partial<Omit<NewFabric, 'code'>>;

/** Bộ lọc công khai (BR-CAT-24.2, Q12): mỗi tham số một giá trị, kết hợp AND. `colorCode` là mã màu. */
export interface FabricFilter {
  season?: FabricSeason;
  pattern?: FabricPattern;
  colorCode?: string;
}
