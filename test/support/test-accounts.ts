import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { TestingModule } from '@nestjs/testing';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import type { AccountType } from '#src/generated/prisma/enums.js';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { createTestUser } from './create-test-user.js';

export const TEST_PASSWORD = 'Abc@1234';

export interface TestAccount {
  id: string;
  email: string;
  token: string;
}

/**
 * Tài khoản test có mật khẩu thật, đăng nhập qua `POST /auth/login`. Mỗi spec dùng một `emailDomain` riêng;
 * `cleanup()` xoá tài khoản theo domain đó và các Vai trò tuỳ biến đã tạo.
 */
export class TestAccounts {
  private readonly prisma: PrismaService;
  private readonly passwords: PasswordService;
  private readonly roleIds: string[] = [];

  constructor(
    private readonly app: INestApplication,
    moduleFixture: TestingModule,
    private readonly emailDomain: string,
  ) {
    this.prisma = moduleFixture.get(PrismaService);
    this.passwords = moduleFixture.get(PasswordService);
  }

  async login(email: string, password = TEST_PASSWORD): Promise<string> {
    const res = await request(this.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  /** Tài khoản theo `AccountType`; Admin và Staff nhận Vai trò hệ thống cùng tên. */
  async create(role: AccountType): Promise<TestAccount> {
    const user = await createTestUser(this.prisma, {
      emailDomain: this.emailDomain,
      emailSuffix: `${role.toLowerCase()}-`,
      passwordHash: await this.passwords.hash(TEST_PASSWORD),
      role,
      emailVerifiedAt: new Date(),
    });
    return { id: user.id, email: user.email, token: await this.login(user.email) };
  }

  /**
   * Tài khoản nội bộ chỉ có đúng các Quyền truyền vào, qua một Vai trò tuỳ biến. Vai trò được gắn trước khi
   * đăng nhập, vì đổi Vai trò làm hết phiên.
   */
  async withPermissions(permissions: readonly Permission[]): Promise<TestAccount> {
    const role = await this.prisma.role.create({
      data: {
        name: `e2e-${randomUUID()}`,
        permissions: { create: permissions.map((permission) => ({ permission })) },
      },
    });
    this.roleIds.push(role.id);
    const user = await createTestUser(this.prisma, {
      emailDomain: this.emailDomain,
      emailSuffix: 'custom-role-',
      passwordHash: await this.passwords.hash(TEST_PASSWORD),
      role: 'STAFF',
      emailVerifiedAt: new Date(),
    });
    await this.prisma.userRole.deleteMany({ where: { userId: user.id } });
    await this.prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    return { id: user.id, email: user.email, token: await this.login(user.email) };
  }

  async cleanup(): Promise<void> {
    // Thao tác back-office ghi audit với actor là tài khoản test; audit giữ khoá ngoại tới user.
    await this.prisma.auditLog.deleteMany({ where: { actor: { email: { endsWith: this.emailDomain } } } });
    await this.prisma.user.deleteMany({ where: { email: { endsWith: this.emailDomain } } });
    if (this.roleIds.length > 0) await this.prisma.role.deleteMany({ where: { id: { in: this.roleIds } } });
  }
}
