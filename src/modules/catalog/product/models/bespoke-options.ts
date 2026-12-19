import { Fit, GarmentType } from '#src/modules/catalog/product/models/product.model.js';
import { StyleOptionKind } from '#src/modules/catalog/style-option/models/style-option.model.js';

/**
 * BR-CAT-25.1: tuỳ chọn May đo trên web theo Loại trang phục. Áo vest, Bộ vest: Vải, Phom, Kiểu ve; Sơ mi: Vải, Phom,
 * Kiểu cổ; Quần âu, Gile: Vải, Phom. Không có Loại trang phục: chỉ Vải (Q13). Hệ thống không chặn kết hợp nào (BR-CAT-25.5).
 */
export interface BespokeOptionSet {
  /** Phom Người mua chọn (BR-CAT-22); `null` khi không áp dụng. */
  fits: Fit[] | null;
  /** Loại kiểu chọn thêm; `null` khi Loại trang phục không có. */
  styleKind: StyleOptionKind | null;
}

const STYLE_BY_GARMENT: Partial<Record<GarmentType, StyleOptionKind>> = {
  [GarmentType.JACKET]: StyleOptionKind.LAPEL,
  [GarmentType.SUIT]: StyleOptionKind.LAPEL,
  [GarmentType.SHIRT]: StyleOptionKind.COLLAR,
};

export function bespokeOptionSet(garmentType: GarmentType | null): BespokeOptionSet {
  if (!garmentType) return { fits: null, styleKind: null };
  return { fits: Object.values(Fit), styleKind: STYLE_BY_GARMENT[garmentType] ?? null };
}
