/** Cùng giá trị với enum Prisma `ShipmentStatus` (fulfillment.md §5). */
export const ShipmentStatus = {
  CREATING: 'CREATING',
  CREATION_UNKNOWN: 'CREATION_UNKNOWN',
  CREATED: 'CREATED',
  CREATION_FAILED: 'CREATION_FAILED',
  PICKED: 'PICKED',
  DELIVERING: 'DELIVERING',
  DELIVERED: 'DELIVERED',
  RETURNING: 'RETURNING',
  RETURNED: 'RETURNED',
  EXCEPTION: 'EXCEPTION',
  CANCELLED: 'CANCELLED',
} as const;
export type ShipmentStatus = (typeof ShipmentStatus)[keyof typeof ShipmentStatus];

export interface Shipment {
  id: string;
  orderId: string;
  status: ShipmentStatus;
  ghnOrderCode: string | null;
  codAmount: bigint;
  lastError: string | null;
}

/** Đang gọi GHN tạo hoặc chưa biết kết quả: huỷ đơn bị từ chối (business/05 §4.5). */
export function isCreationPending(status: ShipmentStatus): boolean {
  return status === ShipmentStatus.CREATING || status === ShipmentStatus.CREATION_UNKNOWN;
}

/** Trạng thái đã có Vận đơn ở GHN (có `ghn_order_code`). */
export function isCreatedAtGhn(status: ShipmentStatus): boolean {
  return !isCreationPending(status) && status !== ShipmentStatus.CREATION_FAILED;
}

/** GHN đang tạo, chưa rõ đã tạo chưa, hoặc đã có Vận đơn chưa huỷ: thông tin giao hàng chỉ còn sửa được ở GHN (BR-ORD-10). */
export function isShipmentInProgress(status: ShipmentStatus): boolean {
  return status !== ShipmentStatus.CREATION_FAILED && status !== ShipmentStatus.CANCELLED;
}

/** GHN đã báo kết quả giao (đã giao, hoặc đang/đã hoàn về): đơn sẽ sang T11 hoặc T12 khi worker áp dụng sự kiện. */
export function hasDeliveryResult(status: ShipmentStatus): boolean {
  return status === ShipmentStatus.DELIVERED || status === ShipmentStatus.RETURNING || status === ShipmentStatus.RETURNED;
}

/** Một dòng hàng gửi GHN: tên, mã SKU, số lượng, đơn giá (VND). */
export interface ShipmentItem {
  name: string;
  code: string;
  quantity: number;
  price: number;
}

/** Dữ liệu `ordering` đưa sang để tạo Vận đơn: bản chụp đơn lúc đặt. */
export interface ShipmentOrder {
  orderId: string;
  /** Mã đơn: `client_order_code` gửi GHN, nên gửi lại không tạo Vận đơn thứ hai (BR-SHP-05). */
  orderNumber: string;
  contactName: string;
  contactPhone: string;
  provinceCode: string;
  wardCode: string;
  address: string;
  totalWeightGrams: number;
  items: ShipmentItem[];
}

/**
 * Kết quả tạo Vận đơn. `created`: đã có ở GHN (cả khi lần chạy trước đã tạo). `failed`: GHN từ chối hẳn; Vận đơn vẫn
 * chờ tạo tới khi caller gọi `recordCreationFailure` cùng giao dịch với Cờ, nên chạy lại giữa chừng không mất Cờ.
 * `wardUnmapped`: phường chưa ánh xạ sang GHN và lỗi có thể do tên địa chỉ, nên Admin cần ánh xạ (US-1004).
 * `skipped`: Vận đơn không còn chờ tạo (đã thất bại hoặc đã huỷ trước đó), không gọi GHN.
 */
export type ShipmentCreation =
  { outcome: 'created'; ghnOrderCode: string } | { outcome: 'failed'; error: string; wardUnmapped?: true } | { outcome: 'skipped' };

/** GHN: gói từ 20 kg dùng dịch vụ hàng nặng (`service_type_id` 5), dưới 20 kg dùng hàng nhẹ (2). */
export const HEAVY_PARCEL_GRAMS = 20_000;

export function ghnServiceTypeFor(weightGrams: number): 2 | 5 {
  return weightGrams >= HEAVY_PARCEL_GRAMS ? 5 : 2;
}

/** Lỗi GHN lưu vào `last_error` và `details` của Cờ, cắt ngắn để vừa cột và màn Staff. */
export function shortError(message: string): string {
  return message.length > 500 ? `${message.slice(0, 497)}...` : message;
}
