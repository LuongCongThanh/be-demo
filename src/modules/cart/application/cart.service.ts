import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { CartViewService } from '#src/modules/cart/application/cart-view.service.js';
import { CartRepository } from '#src/modules/cart/application/ports/cart.repository.js';
import { CART_TTL_MS, MAX_ITEM_QUANTITY, type Cart, type CartView } from '#src/modules/cart/domain/cart.model.js';
import { CatalogService } from '#src/modules/catalog/application/catalog.service.js';
import { InventoryService } from '#src/modules/inventory/application/inventory.service.js';

@Injectable()
export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly view: CartViewService,
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async getGuestCart(sessionId?: string): Promise<CartView> {
    if (!sessionId) return this.view.forCart(await this.createGuestCart());
    const cart = (await this.carts.findActiveGuest(sessionId, new Date())) ?? (await this.createGuestCart(sessionId));
    await this.carts.setExpiresAt(cart.id, new Date(Date.now() + CART_TTL_MS));
    return this.view.forCart(cart);
  }

  async getCustomerCart(userId: string): Promise<CartView> {
    const cart = (await this.carts.findActiveCustomer(userId)) ?? (await this.carts.createCustomer(userId));
    return this.view.forCart(cart);
  }

  async addGuestItem(sessionId: string | undefined, variantId: string, quantity: number): Promise<CartView> {
    return this.addItem((await this.ensureGuestCart(sessionId)).id, variantId, quantity);
  }

  async updateGuestItem(sessionId: string | undefined, itemId: string, quantity: number): Promise<CartView> {
    return this.updateItem((await this.ensureGuestCart(sessionId)).id, itemId, quantity);
  }

  async deleteGuestItem(sessionId: string | undefined, itemId: string): Promise<CartView> {
    return this.deleteItem((await this.ensureGuestCart(sessionId)).id, itemId);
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

  private createGuestCart(sessionId: string = randomUUID()): Promise<Cart> {
    return this.carts.createGuest(sessionId, new Date(Date.now() + CART_TTL_MS));
  }

  private async ensureGuestCart(sessionId?: string): Promise<Cart> {
    if (!sessionId) return this.createGuestCart();
    return (await this.carts.findActiveGuest(sessionId, new Date())) ?? this.createGuestCart(sessionId);
  }

  private async ensureCustomerCart(userId: string): Promise<Cart> {
    return (await this.carts.findActiveCustomer(userId)) ?? this.carts.createCustomer(userId);
  }

  private async availableQuantity(variantId: string): Promise<number> {
    const [availability] = await this.inventory.getAvailability([variantId]);
    return availability?.availableQuantity ?? 0;
  }

  /** Khoá giỏ rồi đọc lại trạng thái: giỏ có thể đã được gộp hoặc thanh toán trong lúc chờ khoá. */
  private async lockActiveCart(cartId: string): Promise<void> {
    await this.carts.lockCarts([cartId]);
    const cart = await this.carts.findById(cartId);
    if (!cart || cart.status !== 'ACTIVE') throw new NotFoundError('Cart not found');
  }

  /** Các thao tác sửa giỏ khoá dòng `carts` (ADR-0009) để nhiều tab cùng một người không ghi đè nhau. */
  private async addItem(cartId: string, variantId: string, quantity: number): Promise<CartView> {
    await this.transactionRunner.run(async () => {
      await this.lockActiveCart(cartId);
      const [variant] = await this.catalog.getVariantSummaries([variantId]);
      if (!variant || variant.status !== 'ACTIVE') throw new NotFoundError('Active variant not found');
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
