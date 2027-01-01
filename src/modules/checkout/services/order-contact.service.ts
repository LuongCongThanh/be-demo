import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { AdminOrdersService, ORDER_NOT_FOUND } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderContactRepository } from '#src/modules/checkout/services/contracts/order-contact.repository.js';
import type { AdminOrderDetail } from '#src/modules/checkout/models/admin-order.model.js';
import { diffContact, isContactEditable, type OrderContactPatch } from '#src/modules/checkout/models/order-contact.model.js';

/**
 * Quản lý shop sửa họ tên, SĐT, địa chỉ chi tiết của đơn (US-610, BR-ORD-10). Khoá đơn như bàn giao, nên GHN luôn nhận
 * thông tin đã sửa hoặc lần sửa bị từ chối. Lượt dùng Voucher giữ SĐT lúc đặt (BR-VCH-07), nên không đụng tới.
 */
@Injectable()
export class OrderContactService {
  constructor(
    private readonly contacts: OrderContactRepository,
    private readonly fulfillment: FulfillmentService,
    private readonly auditLog: AuditLog,
    private readonly transactionRunner: TransactionRunner,
    private readonly reads: AdminOrdersService,
  ) {}

  async update(orderId: string, patch: OrderContactPatch, actorUserId: string): Promise<AdminOrderDetail> {
    if (Object.values(patch).every((value) => value === undefined)) {
      throw new InvalidInputError('Send at least one of contactName, contactPhone and shippingAddress');
    }
    await this.transactionRunner.run(async () => {
      const current = await this.contacts.lock(orderId);
      if (!current) throw new NotFoundError(ORDER_NOT_FOUND);
      if (!isContactEditable(current.status)) {
        throw new ConflictError(`Contact cannot change once the order is ${current.status}`, { code: 'contact_not_editable' });
      }
      if (await this.fulfillment.hasShipmentInProgress(orderId)) {
        throw new ConflictError('Order already has a shipment in progress; change the address at GHN', { code: 'shipment_in_progress' });
      }
      const change = diffContact(current, patch);
      if (!change) return;
      await this.contacts.update(orderId, change.after);
      await this.auditLog.record({ actorUserId, action: 'order.contact-update', entityType: 'order', entityId: orderId, ...change });
    });
    return this.reads.get(orderId, { canManage: true });
  }
}
