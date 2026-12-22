import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { InventoryMovement, MovementQuery } from '#src/modules/inventory/models/inventory-overview.model.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import type {
  InventoryLevel,
  NewInventoryMovement,
  NewStockCount,
  StockCount,
  StockCountConfirmation,
  StockLine,
} from '#src/modules/inventory/models/inventory.model.js';

@Injectable()
export class PrismaInventoryRepository extends InventoryRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findLevels(variantIds: string[], options?: { lockForUpdate?: boolean }): Promise<InventoryLevel[]> {
    if (variantIds.length === 0) return [];
    const { tx } = this.txHost;
    if (options?.lockForUpdate) {
      if (!this.txHost.isTransactionActive()) {
        throw new Error('lockForUpdate requires an active transaction: call it inside TransactionRunner.run()');
      }
      await tx.$queryRaw`
        SELECT variant_id FROM inventories
        WHERE variant_id IN (${Prisma.join(variantIds.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY variant_id FOR UPDATE
      `;
    }
    const rows = await tx.inventory.findMany({ where: { variantId: { in: variantIds } } });
    return rows.map(({ variantId, quantity, reservedQuantity }) => ({ variantId, quantity, reservedQuantity }));
  }

  async createLevel(variantId: string): Promise<void> {
    await this.txHost.tx.inventory.create({ data: { variantId, quantity: 0, reservedQuantity: 0 } });
  }

  async setQuantity(variantId: string, quantity: number): Promise<void> {
    await this.txHost.tx.inventory.update({ where: { variantId }, data: { quantity } });
  }

  async decrementIfSufficient(variantId: string, quantity: number, reservedQuantity: number): Promise<boolean> {
    const updated = await this.txHost.tx.inventory.updateMany({
      where: { variantId, quantity: { gte: quantity + reservedQuantity } },
      data: { quantity: { decrement: quantity } },
    });
    return updated.count === 1;
  }

  async addMovement(movement: NewInventoryMovement): Promise<void> {
    await this.txHost.tx.inventoryMovement.create({ data: movement });
  }

  async sumAwaitingQuantity(variantId: string): Promise<number> {
    const awaiting = await this.txHost.tx.awaitingDispatchItem.aggregate({
      where: { variantId },
      _sum: { quantity: true },
    });
    return awaiting._sum.quantity ?? 0;
  }

  async sumAwaitingQuantities(variantIds: string[]): Promise<Map<string, number>> {
    if (variantIds.length === 0) return new Map();
    const groups = await this.txHost.tx.awaitingDispatchItem.groupBy({
      by: ['variantId'],
      where: { variantId: { in: variantIds } },
      _sum: { quantity: true },
    });
    return new Map(groups.map((group) => [group.variantId, group._sum.quantity ?? 0]));
  }

  async findVariantIdsAvailableBelow(threshold: number): Promise<string[]> {
    const rows = await this.txHost.tx.$queryRaw<{ variant_id: string }[]>`
      SELECT variant_id FROM inventories WHERE GREATEST(quantity - reserved_quantity, 0) < ${threshold}
    `;
    return rows.map((row) => row.variant_id);
  }

  findMovements({ variantId, from, to, type, page, limit }: MovementQuery): Promise<Paginated<InventoryMovement>> {
    const where: Prisma.InventoryMovementWhereInput = {
      ...(variantId ? { variantId } : {}),
      ...(type ? { type } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    };
    const { tx } = this.txHost;
    return paginate(
      page,
      limit,
      ({ skip, take }) =>
        tx.inventoryMovement.findMany({
          where,
          orderBy: [...NEWEST_FIRST],
          skip,
          take,
          select: {
            id: true,
            createdAt: true,
            variantId: true,
            type: true,
            quantityDelta: true,
            beforeQuantity: true,
            afterQuantity: true,
            reason: true,
            note: true,
            orderId: true,
            actorUserId: true,
          },
        }),
      () => tx.inventoryMovement.count({ where }),
    );
  }

  async addAwaitingDispatch(orderId: string, lines: StockLine[]): Promise<void> {
    await this.txHost.tx.awaitingDispatchItem.createMany({
      data: lines.map((line) => ({ orderId, variantId: line.variantId, quantity: line.quantity })),
    });
  }

  findAwaitingDispatch(orderId: string): Promise<StockLine[]> {
    return this.txHost.tx.awaitingDispatchItem.findMany({
      where: { orderId },
      orderBy: { variantId: 'asc' },
      select: { variantId: true, quantity: true },
    });
  }

  async removeAwaitingDispatch(orderId: string): Promise<void> {
    await this.txHost.tx.awaitingDispatchItem.deleteMany({ where: { orderId } });
  }

  async incrementQuantity(variantId: string, quantity: number): Promise<void> {
    await this.txHost.tx.inventory.update({ where: { variantId }, data: { quantity: { increment: quantity } } });
  }

  createStockCount(count: NewStockCount): Promise<StockCount> {
    return this.txHost.tx.inventoryStockCount.create({ data: count });
  }

  findStockCount(id: string): Promise<StockCount | null> {
    return this.txHost.tx.inventoryStockCount.findUnique({ where: { id } });
  }

  async confirmStockCount(id: string, confirmation: StockCountConfirmation): Promise<StockCount | null> {
    // Conditional on confirmedAt IS NULL so a count can never be confirmed twice, even without the row lock.
    const { count } = await this.txHost.tx.inventoryStockCount.updateMany({
      where: { id, confirmedAt: null },
      data: confirmation,
    });
    if (count === 0) return null;
    return this.txHost.tx.inventoryStockCount.findUniqueOrThrow({ where: { id } });
  }
}
