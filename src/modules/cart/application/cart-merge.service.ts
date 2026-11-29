import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CartViewService } from '#src/modules/cart/application/cart-view.service.js';
import { CartRepository } from '#src/modules/cart/application/ports/cart.repository.js';
import { MAX_ITEM_QUANTITY, type CartView, type MergeWarning } from '#src/modules/cart/domain/cart.model.js';
import { CatalogService } from '#src/modules/catalog/application/catalog.service.js';
import { InventoryService } from '#src/modules/inventory/application/inventory.service.js';

/** Gộp giỏ Khách vãng lai vào giỏ Khách hàng khi đăng nhập (BR-CRT-03). */
@Injectable()
export class CartMergeService {
  constructor(
    private readonly carts: CartRepository,
    private readonly view: CartViewService,
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async mergeGuestCart(userId: string, sessionId: string): Promise<CartView & { warnings: MergeWarning[] }> {
    return this.transactionRunner.run(async () => {
      const found = await this.carts.findActiveGuest(sessionId, new Date());
      if (!found) throw new NotFoundError('Guest cart not found');
      const customer = (await this.carts.findActiveCustomer(userId)) ?? (await this.carts.createCustomer(userId));

      // ADR-0009: khoá cả hai giỏ (adapter khoá theo id tăng dần), rồi đọc lại giỏ vãng lai
      // vì một lần gộp khác có thể đã xong trong lúc chờ khoá.
      await this.carts.lockCarts([found.id, customer.id]);
      const guest = await this.carts.findActiveGuest(sessionId, new Date());
      if (!guest || guest.id !== found.id) throw new NotFoundError('Guest cart not found');
      const lockedCustomer = await this.carts.findById(customer.id);
      if (!lockedCustomer || lockedCustomer.status !== 'ACTIVE') throw new NotFoundError('Cart not found');

      const guestItems = await this.carts.listItems(guest.id);
      const variants = new Map(
        (await this.catalog.getVariantSummaries(guestItems.map((item) => item.variantId))).map((v) => [v.id, v]),
      );
      const availability = new Map(
        (await this.inventory.getAvailability(guestItems.map((item) => item.variantId))).map((a) => [
          a.variantId,
          a.availableQuantity,
        ]),
      );

      const warnings: MergeWarning[] = [];
      for (const guestItem of guestItems) {
        const variant = variants.get(guestItem.variantId);
        if (!variant || variant.status !== 'ACTIVE') {
          warnings.push({ variantId: guestItem.variantId, reason: 'Variant unavailable', quantity: 0 });
          continue;
        }
        const customerItem = await this.carts.findItemByVariant(customer.id, guestItem.variantId);
        const total = (customerItem?.quantity ?? 0) + guestItem.quantity;
        const quantity = Math.min(total, availability.get(guestItem.variantId) ?? 0, MAX_ITEM_QUANTITY);
        if (quantity < total) {
          warnings.push({ variantId: guestItem.variantId, reason: 'Quantity capped', quantity });
        }
        if (quantity === 0) continue;
        await this.carts.upsertItem(customer.id, guestItem.variantId, quantity, variant.price);
      }
      await this.carts.markMerged(guest.id, new Date());
      return { ...(await this.view.byId(customer.id)), warnings };
    });
  }
}
