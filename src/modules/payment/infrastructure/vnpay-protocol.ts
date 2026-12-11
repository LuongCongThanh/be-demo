import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { GatewayPaymentStatus } from '#src/modules/payment/domain/payment.model.js';
import { hmacHex, signatureMatches } from '#src/modules/payment/infrastructure/gateway-signature.js';

/** Quy ước VNPay 2.1.0 (HMAC-SHA512). Hàm thuần, không đọc cấu hình. */
export type VnpayParams = Record<string, string>;

/** Chữ ký URL thanh toán và IPN: mọi `vnp_*` (trừ hash) sắp theo tên, nối dạng query string. */
export function signVnpayParams(params: VnpayParams, secret: string): string {
  const data = new URLSearchParams(
    Object.entries(params)
      .filter(([key, value]) => key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType' && value !== '')
      // So theo code unit (-1/0/1), không dùng localeCompare: chữ ký VNPay cần thứ tự byte cố định.
      .sort(([left], [right]) => Number(left > right) - Number(left < right)),
  ).toString();
  return hmacHex('sha512', secret, data);
}

export function verifyVnpayParams(params: VnpayParams, secret: string): boolean {
  return signatureMatches(signVnpayParams(params, secret), params.vnp_SecureHash);
}

const QUERYDR_REQUEST_FIELDS = [
  'vnp_RequestId',
  'vnp_Version',
  'vnp_Command',
  'vnp_TmnCode',
  'vnp_TxnRef',
  'vnp_TransactionDate',
  'vnp_CreateDate',
  'vnp_IpAddr',
  'vnp_OrderInfo',
] as const;

const QUERYDR_RESPONSE_FIELDS = [
  'vnp_ResponseId',
  'vnp_Command',
  'vnp_ResponseCode',
  'vnp_Message',
  'vnp_TmnCode',
  'vnp_TxnRef',
  'vnp_Amount',
  'vnp_BankCode',
  'vnp_PayDate',
  'vnp_TransactionNo',
  'vnp_TransactionType',
  'vnp_TransactionStatus',
  'vnp_OrderInfo',
  'vnp_PromotionCode',
  'vnp_PromotionAmount',
] as const;

/** querydr ký chuỗi các trường cố định nối bằng `|` (không sắp theo tên như URL thanh toán). */
export function signQuerydrRequest(params: VnpayParams, secret: string): string {
  return hmacHex('sha512', secret, QUERYDR_REQUEST_FIELDS.map((field) => params[field] ?? '').join('|'));
}

export function verifyQuerydrResponse(params: VnpayParams, secret: string): boolean {
  const data = QUERYDR_RESPONSE_FIELDS.map((field) => params[field] ?? '').join('|');
  return signatureMatches(hmacHex('sha512', secret, data), params.vnp_SecureHash);
}

/**
 * Trạng thái thanh toán theo `vnp_TransactionStatus`: `00` đã thu; `01` chưa hoàn tất và `07` nghi gian lận
 * (VNPay còn giữ, chưa kết luận) là chờ; còn lại là thất bại. IPN còn đòi `vnp_ResponseCode = 00` để là đã thu.
 */
export function vnpayStatus(transactionStatus: string, responseCode = '00'): GatewayPaymentStatus {
  if (transactionStatus === '00') return responseCode === '00' ? 'CAPTURED' : 'FAILED';
  if (transactionStatus === '01' || transactionStatus === '07') return 'PENDING';
  return 'FAILED';
}

/** `vnp_Amount` là VND × 100. */
export function vnpayAmount(raw: string | undefined): bigint {
  if (!raw || !/^\d+$/.test(raw) || BigInt(raw) % 100n !== 0n) {
    throw new InvalidInputError('VNPay amount is invalid');
  }
  return BigInt(raw) / 100n;
}

/** `yyyyMMddHHmmss` theo giờ Việt Nam (GMT+7), định dạng mọi trường ngày của VNPay. */
export function vnpayDate(date: Date): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString();
  return shifted.slice(0, 19).replace(/[-T:]/g, '');
}
