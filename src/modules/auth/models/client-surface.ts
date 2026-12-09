import { AccountType } from '#src/modules/auth/models/account.model.js';

/** Header khai bề mặt client lúc đăng nhập; chỉ `POST /auth/login` và `POST /auth/google` đọc (auth.md §4.1). */
export const CLIENT_SURFACE_HEADER = 'X-Client-Surface';

/** Bề mặt client khai lúc đăng nhập qua header `X-Client-Surface` (BR-AUTH-08, auth.md §4.1). */
export const ClientSurface = { STOREFRONT: 'storefront', BACKOFFICE: 'backoffice' } as const;
export type ClientSurface = (typeof ClientSurface)[keyof typeof ClientSurface];

export const CLIENT_SURFACES: readonly ClientSurface[] = Object.values(ClientSurface);

export function isClientSurface(value: unknown): value is ClientSurface {
  return typeof value === 'string' && (CLIENT_SURFACES as readonly string[]).includes(value);
}

/** Bề mặt duy nhất nhận loại Tài khoản: `CUSTOMER` ở `storefront`; `STAFF`, `ADMIN` ở `backoffice`. */
export function surfaceForAccountType(accountType: AccountType): ClientSurface {
  return accountType === AccountType.CUSTOMER ? ClientSurface.STOREFRONT : ClientSurface.BACKOFFICE;
}

export function surfaceAcceptsAccountType(surface: ClientSurface, accountType: AccountType): boolean {
  return surfaceForAccountType(accountType) === surface;
}
