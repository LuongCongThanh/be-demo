import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function hmacHex(algorithm: 'sha256' | 'sha512', secret: string, data: string): string {
  return createHmac(algorithm, secret).update(data, 'utf8').digest('hex');
}

/** So chữ ký hex theo thời gian hằng (không lộ vị trí byte sai). */
export function signatureMatches(expectedHex: string, actual: string | undefined): boolean {
  if (!actual || !/^[a-f\d]+$/i.test(actual) || actual.length !== expectedHex.length) return false;
  return timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(actual.toLowerCase(), 'hex'));
}

/** Khoá chống trùng thông báo: cùng kết quả của cùng giao dịch luôn ra cùng khoá (BR-PAY-03). */
export function dedupKey(...parts: string[]): string {
  return createHash('sha256').update(JSON.stringify(parts), 'utf8').digest('hex');
}
