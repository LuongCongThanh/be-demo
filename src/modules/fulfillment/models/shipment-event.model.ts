import { ShipmentStatus } from '#src/modules/fulfillment/models/shipment.model.js';

/** Cùng giá trị với enum Prisma `ShipmentEventSource` (BR-SHP-06). */
export const ShipmentEventSource = { WEBHOOK: 'WEBHOOK', RECONCILIATION: 'RECONCILIATION' } as const;
export type ShipmentEventSource = (typeof ShipmentEventSource)[keyof typeof ShipmentEventSource];

/**
 * Tác động của một trạng thái GHN lên đơn (spec 128 Q1). `progress`: chỉ đổi Vận đơn. `delivered`: T11. `returned`:
 * T12. `incident`: Cờ `shipment_exception`, đơn giữ `SHIPPING` (BR-SHP-08). `cancelled`: GHN huỷ, là sự cố trừ khi hệ
 * thống đã yêu cầu huỷ.
 */
export type ShipmentOutcome = 'progress' | 'delivered' | 'returned' | 'incident' | 'cancelled';

export interface GhnStatusMeaning {
  shipmentStatus: ShipmentStatus;
  outcome: ShipmentOutcome;
}

const PROGRESS = (shipmentStatus: ShipmentStatus): GhnStatusMeaning => ({ shipmentStatus, outcome: 'progress' });

/** 23 mã trạng thái của GHN (developer.ghn.vn, Order Status Codes). */
const GHN_STATUSES: Readonly<Record<string, GhnStatusMeaning>> = {
  ready_to_pick: PROGRESS(ShipmentStatus.CREATED),
  picking: PROGRESS(ShipmentStatus.CREATED),
  money_collect_picking: PROGRESS(ShipmentStatus.CREATED),
  picked: PROGRESS(ShipmentStatus.PICKED),
  storing: PROGRESS(ShipmentStatus.PICKED),
  sorting: PROGRESS(ShipmentStatus.PICKED),
  transporting: PROGRESS(ShipmentStatus.PICKED),
  delivering: PROGRESS(ShipmentStatus.DELIVERING),
  money_collect_delivering: PROGRESS(ShipmentStatus.DELIVERING),
  delivery_fail: PROGRESS(ShipmentStatus.DELIVERING),
  waiting_to_return: PROGRESS(ShipmentStatus.DELIVERING),
  delivered: { shipmentStatus: ShipmentStatus.DELIVERED, outcome: 'delivered' },
  return: { shipmentStatus: ShipmentStatus.RETURNING, outcome: 'returned' },
  return_transporting: { shipmentStatus: ShipmentStatus.RETURNING, outcome: 'returned' },
  return_sorting: { shipmentStatus: ShipmentStatus.RETURNING, outcome: 'returned' },
  returning: { shipmentStatus: ShipmentStatus.RETURNING, outcome: 'returned' },
  return_fail: { shipmentStatus: ShipmentStatus.RETURNING, outcome: 'returned' },
  returned: { shipmentStatus: ShipmentStatus.RETURNED, outcome: 'returned' },
  exception: { shipmentStatus: ShipmentStatus.EXCEPTION, outcome: 'incident' },
  lost: { shipmentStatus: ShipmentStatus.EXCEPTION, outcome: 'incident' },
  damage: { shipmentStatus: ShipmentStatus.EXCEPTION, outcome: 'incident' },
  scrap: { shipmentStatus: ShipmentStatus.EXCEPTION, outcome: 'incident' },
  cancel: { shipmentStatus: ShipmentStatus.CANCELLED, outcome: 'cancelled' },
};

/** Ý nghĩa của một mã GHN; `null` với mã lạ (không đổi gì, chỉ ghi log). */
export function meaningOfGhnStatus(ghnStatus: string): GhnStatusMeaning | null {
  return Object.hasOwn(GHN_STATUSES, ghnStatus) ? GHN_STATUSES[ghnStatus]! : null;
}

/**
 * Khoá khử trùng lặp: trạng thái + thời điểm GHN (03-api). Không gồm `Type`: một thay đổi sinh nhiều callback theo
 * loại, và Đối soát đọc lại cùng thay đổi đó, đều gộp một dòng (spec 128 Q4).
 */
export function shipmentEventDedupKey(ghnStatus: string, occurredAt: Date): string {
  return `${ghnStatus}@${occurredAt.toISOString()}`;
}

/** Trường được lưu của payload GHN: bỏ tên, số điện thoại tài xế và ảnh giao hàng (spec 128 Q20). */
export const STORED_GHN_FIELDS = ['OrderCode', 'ClientOrderCode', 'Type', 'Status', 'Time', 'Reason', 'ReasonCode'] as const;

export function storedGhnPayload(payload: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(STORED_GHN_FIELDS.filter((field) => payload[field] !== undefined).map((field) => [field, payload[field]]));
}

/** Một sự kiện GHN cần đổi đơn, chờ worker `checkout` áp dụng. */
export interface PendingShipmentEvent {
  id: string;
  orderId: string;
  ghnStatus: string;
  outcome: Exclude<ShipmentOutcome, 'progress'>;
  /** Thời điểm GHN báo (`Time` của callback, `updated_date` của Đối soát): `delivered_at` của T11 lấy từ đây. */
  occurredAt: Date;
  attempts: number;
  /** Lúc lưu: hết cửa sổ thử lại 24 giờ tính từ đây. */
  receivedAt: Date;
}

/**
 * Sự kiện có cần worker `checkout` áp dụng không. `cancel` khi Vận đơn đã `CANCELLED` (hệ thống đã yêu cầu huỷ) là bước
 * đã qua, không phải sự cố (spec 128 Q14).
 */
export function needsOrderChange(meaning: GhnStatusMeaning | null, currentStatus: ShipmentStatus): boolean {
  if (!meaning || meaning.outcome === 'progress') return false;
  return !(meaning.outcome === 'cancelled' && currentStatus === ShipmentStatus.CANCELLED);
}

/** Áp dụng lại sự kiện tới sớm: 1, 2, 5, 10, 30 phút rồi mỗi giờ (04-data-flows §9.3). */
const RETRY_DELAYS_MINUTES = [1, 2, 5, 10, 30, 60] as const;
/** Ngừng thử sau 10 lần hoặc 24 giờ kể từ lúc nhận (04-data-flows §9.3). */
export const MAX_APPLY_ATTEMPTS = 10;
export const MAX_RETRY_WINDOW_MS = 24 * 60 * 60_000;

/** Thời điểm thử lại sau lần thử thứ `attempts` (≥ 1); `null` khi đã hết lượt hoặc quá 24 giờ. */
export function nextAttemptAt(attempts: number, receivedAt: Date, now: Date): Date | null {
  if (attempts >= MAX_APPLY_ATTEMPTS) return null;
  const delayMinutes = RETRY_DELAYS_MINUTES[Math.min(attempts, RETRY_DELAYS_MINUTES.length) - 1]!;
  const next = new Date(now.getTime() + delayMinutes * 60_000);
  return next.getTime() - receivedAt.getTime() > MAX_RETRY_WINDOW_MS ? null : next;
}
