import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

/**
 * Header client được gửi cross-origin. Liệt kê rõ (CORS theo whitelist, 05-auth-security.md §1)
 * thay vì phản chiếu mọi header trình duyệt xin. Thêm header mới mà client gửi thì thêm ở đây.
 * `bootstrap/` không import `modules/`, nên tên header viết lại dạng chuỗi.
 */
export const CORS_ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-Request-Id',
  'Idempotency-Key',
  'X-Cart-Session',
  'X-Client-Surface',
] as const;

/** `credentials: true` để trình duyệt gửi/nhận cookie refresh token. */
export function buildCorsOptions(origin: string): CorsOptions {
  return { origin, credentials: true, allowedHeaders: [...CORS_ALLOWED_HEADERS] };
}
