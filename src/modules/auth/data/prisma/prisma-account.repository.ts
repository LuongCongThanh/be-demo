import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import type {
  Account,
  AccountStatus,
  GoogleLink,
  NewGoogleCustomer,
  NewPendingCustomer,
  PasswordFromLink,
  SessionState,
} from '#src/modules/auth/models/account.model.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

function isEmailTaken(err: unknown): boolean {
  return isUniqueViolation(err, 'email') || violatedUniqueIndex(err) === 'users_email_key';
}

/** Chỉ unique `email` mới là "email đã tồn tại" (unique khác giữ nguyên lỗi gốc). */
function rethrowEmailInUse(err: unknown): never {
  if (isEmailTaken(err)) throw new ConflictError(EMAIL_IN_USE_MESSAGE);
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

  // Hai truy vấn, không `OR`: khi subject và email khớp hai Tài khoản khác nhau, luôn chọn Tài khoản của subject.
  async findByGoogleSubjectOrEmail(googleSubject: string, email: string): Promise<Account | null> {
    const { user } = this.txHost.tx;
    return (await user.findUnique({ where: { googleSubject } })) ?? user.findUnique({ where: { email } });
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

  async createGoogleCustomer(account: NewGoogleCustomer): Promise<Account> {
    try {
      return await this.txHost.tx.user.create({
        data: {
          email: account.email,
          fullName: account.fullName,
          googleSubject: account.googleSubject,
          emailVerifiedAt: account.emailVerifiedAt,
          role: 'CUSTOMER',
          status: 'ACTIVE',
          interfaceLocale: account.locale,
          emailLocale: account.locale,
        },
      });
    } catch (err) {
      // Hai request đồng thời cùng idToken có thể đụng `google_subject` trước `email`: cả hai là cùng một xung đột.
      if (isEmailTaken(err) || isUniqueViolation(err, 'googleSubject') || violatedUniqueIndex(err) === 'users_google_subject_key') {
        throw new ConflictError(EMAIL_IN_USE_MESSAGE);
      }
      throw err;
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

  async createInvitedStaff(email: string): Promise<string> {
    try {
      // Không mật khẩu, họ tên hay số điện thoại: người được mời tự đặt mật khẩu qua Lời mời và tự điền họ tên.
      const user = await this.txHost.tx.user.create({ data: { email, role: 'STAFF', status: 'PENDING' }, select: { id: true } });
      return user.id;
    } catch (err) {
      rethrowEmailInUse(err);
    }
  }

  async changeEmail(id: string, email: string, status: AccountStatus): Promise<void> {
    try {
      await this.txHost.tx.user.update({
        where: { id },
        data: { email, passwordHash: null, emailVerifiedAt: null, status, sessionVersion: { increment: 1 } },
      });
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

  linkGoogle(id: string, link: GoogleLink): Promise<Account> {
    return this.txHost.tx.user.update({
      where: { id },
      data: {
        googleSubject: link.googleSubject,
        emailVerifiedAt: link.emailVerifiedAt,
        ...(link.activate && { status: 'ACTIVE' }),
      },
    });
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

  changePassword(id: string, passwordHash: string): Promise<Account> {
    return this.txHost.tx.user.update({ where: { id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
  }

  async bumpSessionVersion(id: string): Promise<void> {
    await this.txHost.tx.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
  }
}
