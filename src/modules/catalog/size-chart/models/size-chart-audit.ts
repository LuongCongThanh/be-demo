import type { BodyMeasurement, SizeChartCell, SizeChartKey } from '#src/modules/catalog/size-chart/models/size-chart.model.js';

/** `audit_logs.entity_type` của một dòng size trong Bảng số đo (ticket 89). */
export const SIZE_CHART_ROW_AUDIT_ENTITY = 'size-chart-row';

/** Dòng không có id riêng: khoá là Loại trang phục, Giới tính và size (`entity_id` là text, AC06). */
export function sizeChartRowAuditId({ garmentType, gender }: SizeChartKey, sizeId: string): string {
  return `${garmentType}:${gender}:${sizeId}`;
}

/** Giá trị mm của một size, theo số đo; ô của size khác bị bỏ. */
export function sizeChartRowValues(cells: readonly Pick<SizeChartCell, 'sizeId' | 'measurement' | 'valueMm'>[], sizeId: string) {
  const values: Partial<Record<BodyMeasurement, number>> = {};
  for (const cell of cells) {
    if (cell.sizeId === sizeId) values[cell.measurement] = cell.valueMm;
  }
  return values;
}
