import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation, violatedUniqueIndex } from '#src/infrastructure/database/prisma-error.util.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import type {
  Account,
  AddressFields,
  CustomerAddress,
  LoginState,
  NewAccount,
  ProfileChanges,
  SessionState,
} from '#src/modules/identity/auth/domain/account.model.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/identity/auth/domain/auth-rules.js';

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

  findSessionState(id: string): Promise<SessionState | null> {
    return this.txHost.tx.user.findUnique({ where: { id }, select: { sessionVersion: true, role: true } });
  }

  async createCustomer(account: NewAccount): Promise<Account> {
    try {
      return await this.txHost.tx.user.create({ data: { ...account, role: 'CUSTOMER', status: 'ACTIVE' } });
    } catch (err) {
      // Pre-check findByEmail chỉ chặn phần lớn trường hợp trùng; unique của DB mới là chốt chặn thật. Chỉ unique
      // `email` mới là "email đã tồn tại" (unique khác, ví dụ googleSubject, giữ nguyên lỗi gốc).
      if (isUniqueViolation(err, 'email') || violatedUniqueIndex(err) === 'users_email_key') {
        throw new ConflictError(EMAIL_IN_USE_MESSAGE);
      }
      throw err;
    }
  }

  async updateLoginState(id: string, state: LoginState): Promise<void> {
    await this.txHost.tx.user.update({ where: { id }, data: state });
  }

  async clearLoginLock(id: string): Promise<void> {
    await this.txHost.tx.user.update({
      where: { id },
      data: { failedLoginCount: 0, failedLoginStartedAt: null, lockedUntil: null },
    });
  }

  linkGoogleSubject(id: string, googleSubject: string): Promise<Account> {
    return this.txHost.tx.user.update({ where: { id }, data: { googleSubject } });
  }

  async markEmailVerified(id: string): Promise<void> {
    await this.txHost.tx.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  }

  async setPasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.txHost.tx.user.update({ where: { id }, data: { passwordHash } });
  }

  updateCustomerProfile(id: string, changes: ProfileChanges): Promise<Account> {
    return this.txHost.tx.user.update({ where: { id, role: 'CUSTOMER' }, data: changes });
  }

  listAddresses(userId: string): Promise<CustomerAddress[]> {
    return this.txHost.tx.customerAddress.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findAddress(userId: string, addressId: string): Promise<CustomerAddress | null> {
    return this.txHost.tx.customerAddress.findFirst({ where: { id: addressId, userId } });
  }

  async clearDefaultAddress(userId: string): Promise<void> {
    await this.txHost.tx.customerAddress.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }

  createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.txHost.tx.customerAddress.create({ data: { ...fields, userId } });
  }

  updateAddress(addressId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.txHost.tx.customerAddress.update({ where: { id: addressId }, data: fields });
  }

  async deleteAddress(userId: string, addressId: string): Promise<number> {
    const result = await this.txHost.tx.customerAddress.deleteMany({ where: { id: addressId, userId } });
    return result.count;
  }
}
