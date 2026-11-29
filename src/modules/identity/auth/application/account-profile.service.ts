import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import type {
  Account,
  AddressFields,
  CustomerAddress,
  ProfileChanges,
} from '#src/modules/identity/auth/domain/account.model.js';

export interface MeView {
  id: string;
  email: string;
  fullName: string;
  role: Account['role'];
  emailVerified: boolean;
  roles: string[];
  permissions: Permission[];
}

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  interfaceLocale: 'vi' | 'en';
  emailLocale: 'vi' | 'en';
}

function toProfile(account: Account): CustomerProfile {
  return {
    id: account.id,
    email: account.email,
    fullName: account.fullName,
    phone: account.phone,
    interfaceLocale: account.interfaceLocale === 'en' ? 'en' : 'vi',
    emailLocale: account.emailLocale === 'en' ? 'en' : 'vi',
  };
}

@Injectable()
export class AccountProfileService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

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

  async getCustomerProfile(userId: string): Promise<CustomerProfile> {
    return toProfile(await this.accounts.getById(userId));
  }

  async updateCustomerProfile(userId: string, changes: ProfileChanges): Promise<CustomerProfile> {
    return toProfile(await this.accounts.updateCustomerProfile(userId, changes));
  }

  listAddresses(userId: string): Promise<CustomerAddress[]> {
    return this.accounts.listAddresses(userId);
  }

  createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.transactionRunner.run(async () => {
      if (fields.isDefault) await this.accounts.clearDefaultAddress(userId);
      return this.accounts.createAddress(userId, fields);
    });
  }

  updateAddress(userId: string, addressId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.transactionRunner.run(async () => {
      const existing = await this.accounts.findAddress(userId, addressId);
      if (!existing) throw new NotFoundError('Address not found');
      if (fields.isDefault) await this.accounts.clearDefaultAddress(userId);
      return this.accounts.updateAddress(addressId, fields);
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    if ((await this.accounts.deleteAddress(userId, addressId)) === 0) throw new NotFoundError('Address not found');
  }
}
