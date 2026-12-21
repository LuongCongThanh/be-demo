import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CartViewService } from '#src/modules/cart/services/cart-view.service.js';
import { CartRepository } from '#src/modules/cart/services/contracts/cart.repository.js';
import { MAX_ITEM_QUANTITY, type Cart, type CartView } from '#src/modules/cart/models/cart.model.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';

@Injectable()
export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly view: CartViewService,
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async getCustomerCart(userId: string): Promise<CartView> {
    const cart = (await this.carts.findActiveCustomer(userId)) ?? (await this.carts.createCustomer(userId));
    return this.view.forCart(cart);
  }

  async addCustomerItem(userId: string, variantId: string, quantity: number): Promise<CartView> {
    return this.addItem((await this.ensureCustomerCart(userId)).id, variantId, quantity);
  }

  async updateCustomerItem(userId: string, itemId: string, quantity: number): Promise<CartView> {
    return this.updateItem((await this.ensureCustomerCart(userId)).id, itemId, quantity);
  }

  async deleteCustomerItem(userId: string, itemId: string): Promise<CartView> {
    return this.deleteItem((await this.ensureCustomerCart(userId)).id, itemId);
  }

  /**
   * Bỏ khỏi giỏ `ACTIVE` của người mua đúng Biến thể và số lượng vừa đặt (ADR 0009): khoá dòng `carts`, đọc lại,
   * trừ số lượng (về 0 thì xoá dòng); giỏ hết dòng thì `CHECKED_OUT`. Chỉ gọi trong giao dịch đặt đơn.
   * Không có giỏ, hoặc giỏ vừa được đơn khác đóng, thì không ghi gì (Ticket 55, Q1).
   */
  async checkOutOrderedItems(userId: string, ordered: { variantId: string; quantity: number }[]): Promise<void> {
    const cart = await this.carts.findActiveCustomer(userId);
    if (!cart) return;
    await this.carts.lockCarts([cart.id]);
    if ((await this.carts.findById(cart.id))?.status !== 'ACTIVE') return;

    const orderedQuantity = new Map(ordered.map(({ variantId, quantity }) => [variantId, quantity]));
    const items = await this.carts.listItems(cart.id);
    const updates = items
      .filter(({ variantId }) => orderedQuantity.has(variantId))
      .map(({ id, variantId, quantity }) => ({ itemId: id, quantity: Math.max(0, quantity - (orderedQuantity.get(variantId) ?? 0)) }));
    if (updates.length > 0) await this.carts.setItemQuantities(cart.id, updates);
    const remaining = items.length - updates.filter(({ quantity }) => quantity === 0).length;
    if (remaining === 0) await this.carts.markCheckedOut(cart.id);
  }

  private async ensureCustomerCart(userId: string): Promise<Cart> {
    return (await this.carts.findActiveCustomer(userId)) ?? this.carts.createCustomer(userId);
  }

  private async availableQuantity(variantId: string): Promise<number> {
    const [availability] = await this.inventory.getAvailability([variantId]);
    return availability?.availableQuantity ?? 0;
  }

  /** Khoá giỏ rồi đọc lại trạng thái: giỏ có thể đã được thanh toán trong lúc chờ khoá. */
  private async lockActiveCart(cartId: string): Promise<void> {
    await this.carts.lockCarts([cartId]);
    const cart = await this.carts.findById(cartId);
    if (!cart || cart.status !== 'ACTIVE') throw new NotFoundError('Cart not found');
  }

  /** Các thao tác sửa giỏ khoá dòng `carts` (ADR-0009) để nhiều tab cùng một người không ghi đè nhau. */
  private async addItem(cartId: string, variantId: string, quantity: number): Promise<CartView> {
    await this.transactionRunner.run(async () => {
      await this.lockActiveCart(cartId);
      await this.catalog.assertVariantSellable(variantId);
      const [variant] = await this.catalog.getVariantSummaries([variantId]);
      if (!variant) throw new NotFoundError('Active variant not found');
      const available = await this.availableQuantity(variantId);
      if (available <= 0) throw new ConflictError('Variant is out of stock');

      const existing = await this.carts.findItemByVariant(cartId, variantId);
      const total = (existing?.quantity ?? 0) + quantity;
      if (total > available || total > MAX_ITEM_QUANTITY) {
        throw new ConflictError(`Cart quantity is capped at ${Math.min(available, MAX_ITEM_QUANTITY)}`);
      }
      await this.carts.upsertItem(cartId, variantId, total, variant.price);
    });
    return this.view.byId(cartId);
  }

  private async updateItem(cartId: string, itemId: string, quantity: number): Promise<CartView> {
    await this.transactionRunner.run(async () => {
      await this.lockActiveCart(cartId);
      const item = await this.carts.findItem(cartId, itemId);
      if (!item) throw new NotFoundError('Cart item not found');
      const available = await this.availableQuantity(item.variantId);
      if (available <= 0) throw new ConflictError('Variant is out of stock');
      if (quantity > available || quantity > MAX_ITEM_QUANTITY) {
        throw new ConflictError(`Cart quantity is capped at ${Math.min(available, MAX_ITEM_QUANTITY)}`);
      }
      await this.carts.setItemQuantity(itemId, quantity);
    });
    return this.view.byId(cartId);
  }

  private async deleteItem(cartId: string, itemId: string): Promise<CartView> {
    await this.transactionRunner.run(async () => {
      await this.lockActiveCart(cartId);
      if (!(await this.carts.deleteItem(cartId, itemId))) throw new NotFoundError('Cart item not found');
    });
    return this.view.byId(cartId);
  }
}
