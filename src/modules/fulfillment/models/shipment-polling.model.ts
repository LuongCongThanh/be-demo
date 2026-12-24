import { ShipmentStatus, type Shipment } from '#src/modules/fulfillment/models/shipment.model.js';

/** Vận đơn tới lượt Đối soát, kèm lịch tra và lần đổi cuối (mốc 24 giờ của `creation_unknown`). */
export interface PolledShipment extends Shipment {
  pollAttempts: number;
  updatedAt: Date;
}

/** Vận đơn Đối soát tra GHN: đã tạo và chưa tới trạng thái cuối, cùng Vận đơn chưa biết GHN đã tạo chưa. */
export const POLLED_STATUSES = [
  ShipmentStatus.CREATION_UNKNOWN,
  ShipmentStatus.CREATED,
  ShipmentStatus.PICKED,
  ShipmentStatus.DELIVERING,
  ShipmentStatus.RETURNING,
] as const;

/** Lỗi tạm thời liên tiếp tối đa; tới đây ngừng tra Vận đơn đó và cảnh báo (spec 128 Q12). */
export const MAX_POLL_ATTEMPTS = 10;
const POLL_DELAYS_MINUTES = [15, 30, 60, 120, 240] as const;

/** Lần tra kế tiếp sau `attempts` (≥ 1) lỗi tạm thời liên tiếp; `null` = ngừng. Chín lần chờ cộng lại dưới 24 giờ. */
export function nextPollAt(attempts: number, now: Date): Date | null {
  if (attempts >= MAX_POLL_ATTEMPTS) return null;
  const delayMinutes = POLL_DELAYS_MINUTES[Math.min(attempts, POLL_DELAYS_MINUTES.length) - 1]!;
  return new Date(now.getTime() + delayMinutes * 60_000);
}

/**
 * Vận đơn `creation_unknown` mà GHN không có: chốt thất bại khi đã 24 giờ không đổi (spec 128 Q2). Mỗi lần outbox thử
 * lại đều ghi lại Vận đơn, nên mốc này luôn sau lần thử cuối (outbox ngừng sau khoảng 8,5 giờ).
 */
export const CREATION_GIVE_UP_MS = 24 * 60 * 60_000;

export function isCreationGivenUp(lastChangedAt: Date, now: Date): boolean {
  return now.getTime() - lastChangedAt.getTime() >= CREATION_GIVE_UP_MS;
}
