import type { BodyMeasurement, SizeChartCell, SizeChartKey } from '#src/modules/catalog/size-chart/models/size-chart.model.js';

/** Bảng `size_chart_values`: mỗi ô một hàng, giá trị theo mm. */
export abstract class SizeChartRepository {
  abstract findCells(key: SizeChartKey): Promise<SizeChartCell[]>;
  /** Xoá rồi ghi lại các ô của một size; gọi trong giao dịch. */
  abstract replaceRow(key: SizeChartKey, sizeId: string, cells: { measurement: BodyMeasurement; valueMm: number }[]): Promise<void>;
  /** `false` khi size chưa có dòng trong bảng. */
  abstract deleteRow(key: SizeChartKey, sizeId: string): Promise<boolean>;
}
