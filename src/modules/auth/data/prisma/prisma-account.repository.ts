import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import type {
  Account,
  AccountStatus,
  NewAccount,
  NewPendingCustomer,
  NewStaffAccount,
  PasswordFromLink,
  SessionState,
} from '#src/modules/auth/models/account.model.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

/** Chỉ unique `email` mới là "email đã tồn tại" (unique khác, ví dụ googleSubject, giữ nguyên lỗi gốc). */
function rethrowEmailInUse(err: unknown): never {
  if (isUniqueViolation(err, 'email') || violatedUniqueIndex(err) === 'users_email_key') {
    throw new ConflictError(EMAIL_IN_USE_MESSAGE);
  }
  throw err;
}

@Injectable()
export class PrismaAccountRepository extends AccountRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findByEmail(email: string): Promise<Account | null> {
    return this.txHost.tx.user.findUnique({ where: { email } });
  }

  findByGoogleSubjectOrEmail(googleSubject: string, email: string): Promise<Account | null> {
    return this.txHost.tx.user.findFirst({ where: { OR: [{ googleSubject }, { email }] } });
  }

  getById(id: string): Promise<Account> {
    return this.txHost.tx.user.findUniqueOrThrow({ where: { id } });
  }

  async findById(id: string, options?: { lockForUpdate?: boolean }): Promise<Account | null> {
    const { tx } = this.txHost;
    if (options?.lockForUpdate) await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.user.findUnique({ where: { id } });
  }

  findSessionState(id: string): Promise<SessionState | null> {
    return this.txHost.tx.user.findUnique({ where: { id }, select: { sessionVersion: true, role: true, status: true } });
  }

  async createCustomer(account: NewAccount): Promise<Account> {
    // Pre-check findByEmail chỉ chặn phần lớn trường hợp trùng; unique của DB mới là chốt chặn thật.
    try {
      return await this.txHost.tx.user.create({ data: { ...account, role: 'CUSTOMER', status: 'ACTIVE' } });
    } catch (err) {
      rethrowEmailInUse(err);
    }
  }

  async createPendingCustomer(account: NewPendingCustomer): Promise<Account> {
    try {
      return await this.txHost.tx.user.create({
        data: {
          email: account.email,
          fullName: account.fullName,
          role: 'CUSTOMER',
          status: 'PENDING',
          interfaceLocale: account.locale,
          emailLocale: account.locale,
        },
      });
    } catch (err) {
      rethrowEmailInUse(err);
    }
  }

  async createStaff(account: NewStaffAccount): Promise<string> {
    try {
      const user = await this.txHost.tx.user.create({
        data: {
          ...account,
          // Tài khoản nội bộ không có số điện thoại (cột NN dành cho khách) — placeholder cố định giống seed Admin.
          phone: '0000000000',
          role: 'STAFF',
          status: 'ACTIVE',
          // Tài khoản do Admin tạo, không qua bước xác thực email.
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      });
      return user.id;
    } catch (err) {
      rethrowEmailInUse(err);
    }
  }

  async updateStatus(id: string, status: AccountStatus): Promise<void> {
    const disabling = status === 'DISABLED';
    await this.txHost.tx.user.update({
      where: { id },
      data: { status, ...(disabling && { sessionVersion: { increment: 1 } }) },
    });
  }

  linkGoogleSubject(id: string, googleSubject: string): Promise<Account> {
    return this.txHost.tx.user.update({ where: { id }, data: { googleSubject } });
  }

  setPasswordFromLink(id: string, change: PasswordFromLink): Promise<Account> {
    return this.txHost.tx.user.update({
      where: { id },
      data: {
        passwordHash: change.passwordHash,
        emailVerifiedAt: change.emailVerifiedAt,
        ...(change.activate && { status: 'ACTIVE' }),
        ...(change.bumpSessionVersion && { sessionVersion: { increment: 1 } }),
      },
    });
  }
}
