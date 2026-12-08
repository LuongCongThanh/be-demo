import { Injectable } from '@nestjs/common';
import { AccessService } from '#src/modules/auth/application/access.service.js';
import type { AccountClaims } from '#src/modules/auth/domain/role.model.js';

export type AccessClaims = AccountClaims;

/**
 * Tính Vai trò + Quyền của một Tài khoản để đưa vào access token (lúc login / refresh).
 * Quyền = hợp Quyền của các Vai trò được gán; phần tính nằm ở feature access (chủ sở hữu `roles`).
 */
@Injectable()
export class AccessClaimsService {
  constructor(private readonly access: AccessService) {}

  async resolve(user: { id: string; role: string }): Promise<AccessClaims> {
    // Khách hàng không có Vai trò RBAC — khỏi đọc DB.
    if (user.role === 'CUSTOMER') return { roles: [], permissions: [] };
    return this.access.resolveClaims(user.id);
  }
}
