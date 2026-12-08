import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/application/ports/customer-profile.repository.js';
import type {
  AddressFields,
  CustomerAddress,
  CustomerProfileRecord,
  ProfileChanges,
} from '#src/modules/user-profile/domain/customer-profile.model.js';

const PROFILE = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  interfaceLocale: true,
  emailLocale: true,
} as const;

@Injectable()
export class PrismaCustomerProfileRepository extends CustomerProfileRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  getById(id: string): Promise<CustomerProfileRecord> {
    return this.txHost.tx.user.findUniqueOrThrow({ where: { id }, select: PROFILE });
  }

  updateCustomerProfile(id: string, changes: ProfileChanges): Promise<CustomerProfileRecord> {
    return this.txHost.tx.user.update({ where: { id, role: 'CUSTOMER' }, data: changes, select: PROFILE });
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
