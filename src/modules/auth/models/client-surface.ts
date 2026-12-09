import type { AccountType } from '#src/modules/auth/models/account.model.js';

/** Bề mặt client khai lúc đăng nhập qua header `X-Client-Surface` (BR-AUTH-08, auth.md §4.1). */
export const ClientSurface = { STOREFRONT: 'storefront', BACKOFFICE: 'backoffice' } as const;
export type ClientSurface = (typeof ClientSurface)[keyof typeof ClientSurface];

export const CLIENT_SURFACES: readonly ClientSurface[] = Object.values(ClientSurface);

export function isClientSurface(value: unknown): value is ClientSurface {
  return typeof value === 'string' && (CLIENT_SURFACES as readonly string[]).includes(value);
}

/** `storefront` chỉ nhận `CUSTOMER`; `backoffice` chỉ nhận `STAFF`, `ADMIN`. */
export function surfaceAcceptsAccountType(surface: ClientSurface, accountType: AccountType): boolean {
  return surface === ClientSurface.STOREFRONT ? accountType === 'CUSTOMER' : accountType !== 'CUSTOMER';
}
