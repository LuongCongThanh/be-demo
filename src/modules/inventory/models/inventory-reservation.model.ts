/** Trạng thái một Giữ hàng (11-database §4.5, ADR 0003); chỉ `ACTIVE` còn hạn trừ vào Số lượng bán được. */
export const RESERVATION_STATUSES = ['ACTIVE', 'CONVERTED', 'RELEASED', 'EXPIRED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

/** Kết thúc Giữ hàng không thành bán: huỷ đơn chưa thanh toán (`RELEASED`) hoặc quá hạn (`EXPIRED`), T4/T5. */
export const RESERVATION_RELEASE_STATUSES = ['RELEASED', 'EXPIRED'] as const satisfies readonly ReservationStatus[];
export type ReservationReleaseStatus = (typeof RESERVATION_RELEASE_STATUSES)[number];

/** Một Biến thể không đủ hàng để giữ, kèm Số lượng bán được còn lại (BR-INV-06). */
export interface StockShortage {
  variantId: string;
  available: number;
}

/** Kết quả chuyển Giữ hàng của đơn thành bán (04-data-flows §3): `false` là thua, không trừ Tồn kho. */
export interface ReservationConversion {
  converted: boolean;
}
