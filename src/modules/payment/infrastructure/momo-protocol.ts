import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { GatewayPaymentStatus } from '#src/modules/payment/domain/payment.model.js';
import { hmacHex, signatureMatches } from '#src/modules/payment/infrastructure/gateway-signature.js';

/**
 * Quy ước MoMo (HMAC-SHA256, chuỗi `key=value` nối `&` theo thứ tự cố định). `accessKey` luôn là của
 * merchant: body IPN không có trường này, merchant tự chèn vào chuỗi ký.
 */
const CREATE_FIELDS = [
  'accessKey',
  'amount',
  'extraData',
  'ipnUrl',
  'orderId',
  'orderInfo',
  'partnerCode',
  'redirectUrl',
  'requestId',
  'requestType',
] as const;
const IPN_FIELDS = [
  'accessKey',
  'amount',
  'extraData',
  'message',
  'orderId',
  'orderInfo',
  'orderType',
  'partnerCode',
  'payType',
  'requestId',
  'responseTime',
  'resultCode',
  'transId',
] as const;
const QUERY_FIELDS = ['accessKey', 'orderId', 'partnerCode', 'requestId'] as const;

/** Payload MoMo gửi về có thể thiếu trường bất kỳ, nên mọi trường đều có thể là `undefined`. */
export type MomoFields = Partial<Record<string, string>>;

function sign(fields: readonly string[], values: MomoFields, secret: string): string {
  return hmacHex('sha256', secret, fields.map((field) => `${field}=${values[field] ?? ''}`).join('&'));
}

export function signMomoCreate(values: MomoFields, secret: string): string {
  return sign(CREATE_FIELDS, values, secret);
}

export function signMomoQuery(values: MomoFields, secret: string): string {
  return sign(QUERY_FIELDS, values, secret);
}

export function signMomoNotification(values: MomoFields, accessKey: string, secret: string): string {
  return sign(IPN_FIELDS, { ...values, accessKey }, secret);
}

export function verifyMomoNotification(values: MomoFields, accessKey: string, secret: string): boolean {
  return signatureMatches(signMomoNotification(values, accessKey, secret), values.signature);
}

/** `0` đã thu; `1000` (chờ người mua xác nhận), `7000`, `7002` (đang xử lý), `9000` (đã cấp quyền) là chờ. */
export function momoStatus(resultCode: string): GatewayPaymentStatus {
  if (resultCode === '0') return 'CAPTURED';
  return ['1000', '7000', '7002', '9000'].includes(resultCode) ? 'PENDING' : 'FAILED';
}

export function momoAmount(raw: string | undefined): bigint {
  if (!raw || !/^\d+$/.test(raw)) throw new InvalidInputError('MoMo amount is invalid');
  return BigInt(raw);
}

/**
 * `orderExpireTime` (phút) của MoMo: số phút còn lại tới hạn link, ít nhất 1. Trường không nằm trong chữ ký.
 * Tên và đơn vị theo tài liệu v3; chưa đối chiếu sandbox (ghi trong report).
 */
export function momoExpireMinutes(expiresAt: Date, now: Date): number {
  return Math.max(1, Math.floor((expiresAt.getTime() - now.getTime()) / 60_000));
}
