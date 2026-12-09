import type { AccountType } from '#src/modules/auth/models/account.model.js';
import type { ClientSurface } from '#src/modules/auth/models/client-surface.js';

/** `POST /auth/login` và `POST /auth/google` bắt buộc header này (Ticket 99, BR-AUTH-08). */
export const CLIENT_SURFACE_HEADER = 'X-Client-Surface';

/** Bề mặt nhận loại Tài khoản: `CUSTOMER` ở storefront, `STAFF`/`ADMIN` ở back-office. */
export function surfaceFor(role: AccountType): ClientSurface {
  return role === 'CUSTOMER' ? 'storefront' : 'backoffice';
}
