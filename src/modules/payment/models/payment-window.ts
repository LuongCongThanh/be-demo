import { randomInt } from 'node:crypto';

/** Link thanh toán hết hạn ở phút thứ 10 kể từ lúc đặt đơn, mọi lần thử cùng mốc (BR-INV-05). */
export const PAYMENT_LINK_TTL_MS = 10 * 60 * 1000;
/** Không tạo lần thử mới từ phút thứ 7, để người mua còn đủ thời gian trả trước khi link hết hạn. */
export const PAYMENT_ATTEMPT_CUTOFF_MS = 7 * 60 * 1000;

const TXN_REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function paymentLinkExpiresAt(placedAt: Date): Date {
  return new Date(placedAt.getTime() + PAYMENT_LINK_TTL_MS);
}

export function canStartAttempt(placedAt: Date, now: Date): boolean {
  return now.getTime() < placedAt.getTime() + PAYMENT_ATTEMPT_CUTOFF_MS;
}

/**
 * Mã giao dịch gửi Cổng (`vnp_TxnRef`, MoMo `orderId`): mã đơn + 6 ký tự ngẫu nhiên, mỗi lần thử một mã.
 * Chỉ gồm chữ, số và `-` để hợp lệ với cả VNPay và MoMo.
 */
export function newGatewayTxnRef(orderNumber: string): string {
  const suffix = Array.from({ length: 6 }, () => TXN_REF_ALPHABET[randomInt(TXN_REF_ALPHABET.length)]).join('');
  return `${orderNumber}-${suffix}`;
}
