import type { AdministrativeUnit } from '#src/modules/fulfillment/models/administrative-unit.model.js';

/** Tỉnh hoặc phường đang hoạt động trong danh mục 2 cấp của GHN; `aliases` là `extension_names`. */
export interface GhnUnit {
  id: number;
  name: string;
  aliases: string[];
}

/** Phường GHN mà một phường/xã trỏ tới. Tên giữ nguyên văn của GHN: API tạo đơn so đúng tên này. */
export interface GhnWardTarget {
  ghnProvinceId: number;
  ghnProvinceName: string;
  ghnWardId: number;
  ghnWardName: string;
}

export interface GhnWardMapping extends GhnWardTarget {
  wardCode: string;
  /** Admin đã xác nhận; null khi lệnh đồng bộ khớp theo tên. */
  verifiedById: string | null;
}

/** Phường/xã của danh mục kèm ánh xạ GHN, `null` khi chưa ánh xạ. */
export interface WardWithMapping {
  wardCode: string;
  wardName: string;
  provinceCode: string;
  provinceName: string;
  mapping: (GhnWardTarget & Pick<GhnWardMapping, 'verifiedById'>) | null;
}

const TONE_MARKS = /[\u0300\u0301\u0303\u0309\u0323]/g;

/** Khoá so tên: bỏ khác biệt hoa thường, khoảng trắng, dạng Unicode và vị trí dấu thanh ("Hoà" = "Hòa"). */
function nameKey(name: string): string {
  const syllables = name.normalize('NFD').toLowerCase().replace(/[’‘`]/g, "'").replace(/[-–]/g, ' ').trim().split(/\s+/);
  return syllables.map((syllable) => syllable.replace(TONE_MARKS, '') + (syllable.match(TONE_MARKS) ?? []).join('')).join(' ');
}

/** Đơn vị GHN cùng tên: tên chính trước, rồi `aliases`. Không có hoặc có từ hai trở lên → `null`, để Admin chọn. */
export function findSameUnit(name: string, units: readonly GhnUnit[]): GhnUnit | null {
  const key = nameKey(name);
  const named = units.filter((unit) => nameKey(unit.name) === key);
  const matches = named.length > 0 ? named : units.filter((unit) => unit.aliases.some((alias) => nameKey(alias) === key));
  return matches.length === 1 ? matches[0] : null;
}

/** GHN viết tên tỉnh không kèm loại ("Hồ Chí Minh"); tên tỉnh không trùng nhau nên bỏ loại vẫn an toàn. */
export function findSameProvince(name: string, provinces: readonly GhnUnit[]): GhnUnit | null {
  return findSameUnit(name, provinces) ?? findSameUnit(name.replace(/^(tỉnh|thành phố)\s+/i, ''), provinces);
}

export function isSameTarget(left: GhnWardTarget, right: GhnWardTarget): boolean {
  return (
    left.ghnProvinceId === right.ghnProvinceId &&
    left.ghnProvinceName === right.ghnProvinceName &&
    left.ghnWardId === right.ghnWardId &&
    left.ghnWardName === right.ghnWardName
  );
}

/** Phường/xã của một tỉnh mà lệnh đồng bộ không khớp được. */
export interface UnmatchedProvince {
  province: AdministrativeUnit;
  ghnProvince: GhnUnit | null;
  wards: AdministrativeUnit[];
  /** Phường GHN của tỉnh chưa phường/xã nào dùng: nơi Admin tìm ID. */
  unusedGhnWards: GhnUnit[];
}

export interface GhnWardSyncReport {
  created: number;
  updated: number;
  unchanged: number;
  keptVerified: number;
  unmatched: UnmatchedProvince[];
}

/** Kết quả in ra cho người chạy lệnh. */
export function ghnWardSyncLines({ created, updated, unchanged, keptVerified, unmatched }: GhnWardSyncReport): string[] {
  const missing = unmatched.reduce((count, { wards }) => count + wards.length, 0);
  return [
    `GHN ward sync: ${created} created, ${updated} updated, ${unchanged} unchanged, ${keptVerified} confirmed by the Admin kept, ${missing} unmatched`,
    ...unmatched.flatMap(({ province, ghnProvince, wards, unusedGhnWards }) => [
      ghnProvince
        ? `${province.name} (${province.code}) = GHN province ${ghnProvince.id} ${ghnProvince.name}: ${wards.length} unmatched`
        : `${province.name} (${province.code}): not in the GHN catalogue, ${wards.length} unmatched`,
      ...wards.map(({ code, name }) => `  ${code} ${name}`),
      ...(unusedGhnWards.length > 0 ? [`  unused GHN wards: ${unusedGhnWards.map(({ id, name }) => `${id} ${name}`).join(', ')}`] : []),
    ]),
  ];
}
