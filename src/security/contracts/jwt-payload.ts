import type { AccountType } from '#src/generated/prisma/enums.js';

/**
 * Payload JWT đã được JwtStrategy (modules/auth) xác thực, gắn vào request.user. Không mang Quyền:
 * guard tính Quyền từ `role` qua `permissionsOf` (src/security/contracts/role-permissions.ts).
 */
export interface JwtPayload {
  sub: string; // userId
  email: string;
  role: AccountType; // loại tài khoản (CUSTOMER / STAFF / ADMIN), cũng là Vai trò của Tài khoản nội bộ
  sessionVersion: number; // phải khớp users.session_version hiện tại — Mục 13
}
