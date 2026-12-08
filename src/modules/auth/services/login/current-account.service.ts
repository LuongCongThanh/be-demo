import { Injectable } from '@nestjs/common';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import type { Account } from '#src/modules/auth/models/account.model.js';

export interface MeView {
  id: string;
  email: string;
  fullName: string;
  role: Account['role'];
  emailVerified: boolean;
  roles: string[];
  permissions: Permission[];
}

/** Tài khoản đang đăng nhập (`GET /auth/me`, mọi loại Tài khoản, phục vụ khôi phục phiên). */
@Injectable()
export class CurrentAccountService {
  constructor(private readonly accounts: AccountRepository) {}

  async getMe(userId: string, claims: Pick<JwtPayload, 'roles' | 'permissions'>): Promise<MeView> {
    const user = await this.accounts.getById(userId);

    // Map thủ công sang view allow-list — KHÔNG return thẳng `user` (có passwordHash).
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: user.emailVerifiedAt !== null,
      // Từ access token (đúng thứ guard đang áp dụng), không đọc lại DB.
      roles: claims.roles ?? [],
      permissions: claims.permissions ?? [],
    };
  }
}
