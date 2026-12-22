import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { TestingModule } from '@nestjs/testing';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import { createTestUser } from './create-test-user.js';
import { CLIENT_SURFACE_HEADER, surfaceFor } from './client-surface.js';

export const TEST_PASSWORD = 'Abc@1234';

export interface TestAccount {
  id: string;
  email: string;
  token: string;
}

/**
 * Tài khoản test có mật khẩu thật, đăng nhập qua `POST /auth/login`. Mỗi spec dùng một `emailDomain` riêng;
 * `cleanup()` xoá tài khoản theo domain đó. Quyền là của Vai trò cố định theo `AccountType` (ADR 0022).
 */
export class TestAccounts {
  private readonly prisma: PrismaService;
  private readonly passwords: PasswordService;

  constructor(
    private readonly app: INestApplication,
    moduleFixture: TestingModule,
    private readonly emailDomain: string,
  ) {
    this.prisma = moduleFixture.get(PrismaService);
    this.passwords = moduleFixture.get(PasswordService);
  }

  /** Đăng nhập bằng mật khẩu; `role` chọn header `X-Client-Surface` đúng bề mặt của Tài khoản. */
  async login(email: string, role: AccountType = 'CUSTOMER', password = TEST_PASSWORD): Promise<string> {
    const res = await request(this.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set(CLIENT_SURFACE_HEADER, surfaceFor(role))
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  /** Tài khoản theo `AccountType`: `ADMIN` có mọi Quyền, `STAFF` có Quyền của Quản lý shop, `CUSTOMER` không có. */
  async create(role: AccountType): Promise<TestAccount> {
    const user = await createTestUser(this.prisma, {
      emailDomain: this.emailDomain,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await this.passwords.hash(TEST_PASSWORD),
      role,
      emailVerifiedAt: new Date(),
    });
    return { id: user.id, email: user.email, token: await this.login(user.email, role) };
  }

  async cleanup(): Promise<void> {
    // Thao tác back-office ghi audit và lịch sử truy cập với tài khoản test; cả hai giữ khoá ngoại tới user.
    const accounts = { email: { endsWith: this.emailDomain } };
    await this.prisma.dataAccessLog.deleteMany({ where: { OR: [{ staff: accounts }, { subject: accounts }] } });
    await this.prisma.auditLog.deleteMany({ where: { actor: { email: { endsWith: this.emailDomain } } } });
    await this.prisma.user.deleteMany({ where: { email: { endsWith: this.emailDomain } } });
  }
}
