import { Injectable } from '@nestjs/common';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { permissionsOf } from '#src/security/contracts/role-permissions.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import type { Account } from '#src/modules/auth/models/account.model.js';

export interface MeView {
  id: string;
  email: string;
  fullName: string | null;
  role: Account['role'];
  emailVerified: boolean;
  permissions: Permission[];
}

/** Tài khoản đang đăng nhập (`GET /auth/me`, mọi loại Tài khoản, phục vụ khôi phục phiên). */
@Injectable()
export class CurrentAccountService {
  constructor(private readonly accounts: AccountRepository) {}

  async getMe(userId: string): Promise<MeView> {
    const user = await this.accounts.getById(userId);

    // Map thủ công sang view allow-list — KHÔNG return thẳng `user` (có passwordHash).
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: user.emailVerifiedAt !== null,
      // Cùng hằng số guard đang áp dụng, tính từ loại Tài khoản. Client đọc Quyền ở đây, không decode JWT.
      permissions: [...permissionsOf(user.role)].sort(),
    };
  }
}
