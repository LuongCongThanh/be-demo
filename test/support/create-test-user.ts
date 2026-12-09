import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { AccountType, UserStatus } from '#src/generated/prisma/enums.js';

export interface CreateTestUserOptions {
  emailDomain: string;
  emailSuffix: string;
  /** `null`: Tài khoản Chờ kích hoạt chưa có mật khẩu. */
  passwordHash?: string | null;
  role?: AccountType;
  status?: UserStatus;
  emailVerifiedAt?: Date | null;
}

/**
 * Tạo 1 user test với email random (không đụng user thật giữa các lần chạy).
 * Mặc định `role: CUSTOMER` — dùng chung cho mọi e2e spec dưới `test/`. Quyền tính từ `role` (ADR 0022).
 */
export async function createTestUser(prisma: PrismaService, options: CreateTestUserOptions) {
  const email = `${options.emailSuffix}${Date.now()}${Math.random().toString(36).slice(2)}${options.emailDomain}`;

  return prisma.user.create({
    data: {
      email,
      passwordHash: options.passwordHash === undefined ? 'irrelevant-for-this-test' : options.passwordHash,
      fullName: 'Nguyen Van A',
      phone: '0912345678',
      role: options.role ?? 'CUSTOMER',
      status: options.status ?? 'ACTIVE',
      emailVerifiedAt: options.emailVerifiedAt,
    },
  });
}
