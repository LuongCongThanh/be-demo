import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import { NEWEST_FIRST, paginate, type Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { InventoryMovement, MovementQuery } from '#src/modules/inventory/models/inventory-overview.model.js';
import type { ReservationReleaseStatus } from '#src/modules/inventory/models/inventory-reservation.model.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import type {
  InventoryLevel,
  NewInventoryMovement,
  NewStockCount,
  StockCount,
  StockCountConfirmation,
  StockLine,
} from '#src/modules/inventory/models/inventory.model.js';

function uuidList(ids: string[]): Prisma.Sql {
  return Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
}

/** Tổng Giữ hàng ACTIVE còn hạn của một Biến thể; so hạn bằng `clock_timestamp()`, không phải `now()` (04-data-flows §1). */
function activeReservedOf(variantId: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    SELECT COALESCE(SUM(r.quantity), 0) FROM inventory_reservations r
    WHERE r.variant_id = ${variantId} AND r.status = 'ACTIVE' AND r.expires_at > clock_timestamp()`;
}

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
        WHERE variant_id IN (${uuidList(variantIds)})
        ORDER BY variant_id FOR UPDATE
      `;
    }
    // Read after the lock: a reservation committed while waiting for it is counted (BR-INV-02).
    const rows = await tx.$queryRaw<{ variant_id: string; quantity: number; reserved: number }[]>`
      SELECT i.variant_id, i.quantity, (${activeReservedOf(Prisma.sql`i.variant_id`)})::int AS reserved
      FROM inventories i
      WHERE i.variant_id IN (${uuidList(variantIds)})
    `;
    return rows.map((row) => ({ variantId: row.variant_id, quantity: row.quantity, reserved: row.reserved }));
  }

  async createLevel(variantId: string): Promise<void> {
    await this.txHost.tx.inventory.create({ data: { variantId, quantity: 0 } });
  }

  async setQuantity(variantId: string, quantity: number): Promise<void> {
    await this.txHost.tx.inventory.update({ where: { variantId }, data: { quantity } });
  }

  async decrementIfSufficient(variantId: string, quantity: number): Promise<boolean> {
    // One conditional statement (04-data-flows §2.2): a concurrent writer waits on the row lock, then re-checks.
    const updated = await this.txHost.tx.$executeRaw`
      UPDATE inventories SET quantity = quantity - ${quantity}::int, updated_at = clock_timestamp()
      WHERE variant_id = ${variantId}::uuid
        AND quantity >= ${quantity}::int + (${activeReservedOf(Prisma.sql`${variantId}::uuid`)})
    `;
    return updated === 1;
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

  async createReservations(orderId: string, lines: StockLine[], expiresAt: Date): Promise<void> {
    await this.txHost.tx.inventoryReservation.createMany({
      data: lines.map((line) => ({ orderId, variantId: line.variantId, quantity: line.quantity, expiresAt })),
    });
  }

  async convertActiveReservations(orderId: string): Promise<StockLine[] | null> {
    const { tx } = this.txHost;
    // Lock every reservation of the order first: a concurrent release or convert of the order waits on the same rows.
    await tx.$queryRaw`SELECT id FROM inventory_reservations WHERE order_id = ${orderId}::uuid ORDER BY variant_id FOR UPDATE`;
    // One clock read after the lock, so either every Variant of the order still has an ACTIVE unexpired row and all of
    // them convert, or none does (a partial conversion would be a loss that already changed rows).
    const rows = await tx.$queryRaw<{ variant_id: string; quantity: number }[]>`
      WITH clock AS MATERIALIZED (SELECT clock_timestamp() AS at),
      live AS (
        SELECT count(DISTINCT variant_id) AS variants,
               count(*) FILTER (WHERE status = 'ACTIVE' AND expires_at > (SELECT at FROM clock)) AS active
        FROM inventory_reservations WHERE order_id = ${orderId}::uuid
      )
      UPDATE inventory_reservations r
      SET status = 'CONVERTED', resolved_at = (SELECT at FROM clock), updated_at = (SELECT at FROM clock)
      FROM live
      WHERE r.order_id = ${orderId}::uuid AND r.status = 'ACTIVE' AND r.expires_at > (SELECT at FROM clock)
        AND live.variants > 0 AND live.active = live.variants
      RETURNING r.variant_id, r.quantity
    `;
    if (rows.length === 0) return null;
    return rows.map((row) => ({ variantId: row.variant_id, quantity: row.quantity })).sort((a, b) => (a.variantId < b.variantId ? -1 : 1));
  }

  async releaseActiveReservations(orderId: string, status: ReservationReleaseStatus): Promise<number> {
    // Conditional on ACTIVE: when convert won first, the row is no longer ACTIVE and nothing changes.
    const { count } = await this.txHost.tx.inventoryReservation.updateMany({
      where: { orderId, status: 'ACTIVE' },
      data: { status, resolvedAt: new Date() },
    });
    return count;
  }

  async findVariantIdsAvailableBelow(threshold: number): Promise<string[]> {
    const rows = await this.txHost.tx.$queryRaw<{ variant_id: string }[]>`
      SELECT i.variant_id FROM inventories i
      WHERE GREATEST(i.quantity - (${activeReservedOf(Prisma.sql`i.variant_id`)}), 0) < ${threshold}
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
