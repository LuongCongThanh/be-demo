import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/application/ports/customer-profile.repository.js';
import type {
  AddressFields,
  CustomerAddress,
  CustomerProfileRecord,
  ProfileChanges,
} from '#src/modules/user-profile/domain/customer-profile.model.js';

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  interfaceLocale: 'vi' | 'en';
  emailLocale: 'vi' | 'en';
}

function toProfile(record: CustomerProfileRecord): CustomerProfile {
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    phone: record.phone,
    interfaceLocale: record.interfaceLocale === 'en' ? 'en' : 'vi',
    emailLocale: record.emailLocale === 'en' ? 'en' : 'vi',
  };
}

/** Hồ sơ và sổ địa chỉ của Khách hàng đang đăng nhập (`/me`, `/me/addresses`). */
@Injectable()
export class CustomerProfileService {
  constructor(
    private readonly profiles: CustomerProfileRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async getCustomerProfile(userId: string): Promise<CustomerProfile> {
    return toProfile(await this.profiles.getById(userId));
  }

  async updateCustomerProfile(userId: string, changes: ProfileChanges): Promise<CustomerProfile> {
    return toProfile(await this.profiles.updateCustomerProfile(userId, changes));
  }

  listAddresses(userId: string): Promise<CustomerAddress[]> {
    return this.profiles.listAddresses(userId);
  }

  createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.transactionRunner.run(async () => {
      if (fields.isDefault) await this.profiles.clearDefaultAddress(userId);
      return this.profiles.createAddress(userId, fields);
    });
  }

  updateAddress(userId: string, addressId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.transactionRunner.run(async () => {
      const existing = await this.profiles.findAddress(userId, addressId);
      if (!existing) throw new NotFoundError('Address not found');
      if (fields.isDefault) await this.profiles.clearDefaultAddress(userId);
      return this.profiles.updateAddress(addressId, fields);
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    if ((await this.profiles.deleteAddress(userId, addressId)) === 0) throw new NotFoundError('Address not found');
  }
}
