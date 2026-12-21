import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import type { CartStatus as PrismaCartStatus } from '#src/generated/prisma/enums.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { CartRepository } from '#src/modules/cart/services/contracts/cart.repository.js';
import type { Cart, CartItem, CartStatus } from '#src/modules/cart/models/cart.model.js';

type SameValues<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Lỗi biên dịch khi enum Prisma và kiểu trong domain lệch nhau. */
export const cartStatusMatchesPrisma: SameValues<PrismaCartStatus, CartStatus> = true;

const CART_SELECT = { id: true, status: true } as const;

@Injectable()
export class PrismaCartRepository extends CartRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findById(cartId: string): Promise<Cart | null> {
    return this.txHost.tx.cart.findUnique({ where: { id: cartId }, select: CART_SELECT });
  }

  findActiveCustomer(userId: string): Promise<Cart | null> {
    return this.txHost.tx.cart.findFirst({ where: { userId, status: 'ACTIVE' }, select: CART_SELECT });
  }

  createCustomer(userId: string): Promise<Cart> {
    return this.txHost.tx.cart.create({ data: { userId }, select: CART_SELECT });
  }

  async lockCarts(cartIds: string[]): Promise<void> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockCarts requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`
      SELECT id FROM carts
      WHERE id IN (${Prisma.join(cartIds.map((id) => Prisma.sql`${id}::uuid`))})
      ORDER BY id FOR UPDATE
    `;
  }

  async markCheckedOut(cartId: string): Promise<void> {
    await this.txHost.tx.cart.update({ where: { id: cartId }, data: { status: 'CHECKED_OUT' } });
  }

  async setItemQuantities(cartId: string, updates: { itemId: string; quantity: number }[]): Promise<void> {
    const removed = updates.filter(({ quantity }) => quantity <= 0).map(({ itemId }) => itemId);
    if (removed.length > 0) await this.txHost.tx.cartItem.deleteMany({ where: { cartId, id: { in: removed } } });
    for (const { itemId, quantity } of updates.filter((update) => update.quantity > 0)) {
      await this.txHost.tx.cartItem.updateMany({ where: { id: itemId, cartId }, data: { quantity } });
    }
  }

  listItems(cartId: string): Promise<CartItem[]> {
    return this.txHost.tx.cartItem.findMany({ where: { cartId } });
  }

  findItem(cartId: string, itemId: string): Promise<CartItem | null> {
    return this.txHost.tx.cartItem.findFirst({ where: { id: itemId, cartId } });
  }

  findItemByVariant(cartId: string, variantId: string): Promise<CartItem | null> {
    return this.txHost.tx.cartItem.findUnique({ where: { cartId_variantId: { cartId, variantId } } });
  }

  async upsertItem(cartId: string, variantId: string, quantity: number, priceSnapshot: bigint): Promise<void> {
    await this.txHost.tx.cartItem.upsert({
      where: { cartId_variantId: { cartId, variantId } },
      update: { quantity },
      create: { cartId, variantId, quantity, priceSnapshot },
    });
  }

  async setItemQuantity(itemId: string, quantity: number): Promise<void> {
    await this.txHost.tx.cartItem.update({ where: { id: itemId }, data: { quantity } });
  }

  async deleteItem(cartId: string, itemId: string): Promise<boolean> {
    const result = await this.txHost.tx.cartItem.deleteMany({ where: { id: itemId, cartId } });
    return result.count > 0;
  }
}
