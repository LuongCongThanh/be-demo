import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/services/contracts/customer-profile.repository.js';
import type { AddressFields, CustomerAddress } from '#src/modules/user-profile/models/customer-profile.model.js';

/** Sổ địa chỉ của Khách hàng đang đăng nhập (`/me/addresses`). Hồ sơ `/me` ở `MyAccountService`. */
@Injectable()
export class CustomerProfileService {
  constructor(
    private readonly profiles: CustomerProfileRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  listAddresses(userId: string): Promise<CustomerAddress[]> {
    return this.profiles.listAddresses(userId);
  }

  async createAddress(userId: string, fields: AddressFields): Promise<CustomerAddress> {
    await this.fulfillment.assertDeliveryArea(fields);
    return this.transactionRunner.run(async () => {
      if (fields.isDefault) await this.profiles.clearDefaultAddress(userId);
      return this.profiles.createAddress(userId, fields);
    });
  }

  updateAddress(userId: string, addressId: string, fields: AddressFields): Promise<CustomerAddress> {
    return this.transactionRunner.run(async () => {
      const existing = await this.profiles.findAddress(userId, addressId);
      if (!existing) throw new NotFoundError('Address not found');
      await this.fulfillment.assertDeliveryArea(fields);
      if (fields.isDefault) await this.profiles.clearDefaultAddress(userId);
      return this.profiles.updateAddress(addressId, fields);
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    if ((await this.profiles.deleteAddress(userId, addressId)) === 0) throw new NotFoundError('Address not found');
  }
}
