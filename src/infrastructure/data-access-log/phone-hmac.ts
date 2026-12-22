import { createHmac } from 'node:crypto';

/**
 * HMAC-SHA256 (hex) của số điện thoại đã tìm (CMP-07, Ticket 116 Q5). Bỏ khoảng trắng và `-` trước khi băm, như
 * cách `user-profile` chuẩn hoá `q`, để cùng một số ở hai route ra cùng HMAC. Không đọc ngược được ra số thô.
 */
export function phoneHmac(phone: string, secret: string): string {
  return createHmac('sha256', secret).update(phone.replace(/[\s-]/g, '')).digest('hex');
}
