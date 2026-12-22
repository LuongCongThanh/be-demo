import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';

/** `audit_logs.entity_type` của Vải (ticket 89). */
export const FABRIC_AUDIT_ENTITY = 'fabric';

/** Vải ghi vào `before`/`after`: màu chỉ lấy id, không chép tên/mã màu của bảng màu. */
export function fabricAuditView({ color, ...fabric }: Fabric) {
  return { ...fabric, colorId: color.id };
}

export const FABRIC_AUDIT_FIELDS = [
  'code',
  'name',
  'composition',
  'superGrade',
  'weightGramsPerMeter',
  'pattern',
  'season',
  'source',
  'colorId',
  'imageStorageKey',
  'isHidden',
] as const satisfies readonly (keyof ReturnType<typeof fabricAuditView>)[];
