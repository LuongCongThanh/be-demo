import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { adjustmentMovementType, type AdjustmentReason, type InventoryLevel } from '#src/modules/inventory/models/inventory.model.js';

@Injectable()
export class AdminInventoryService {
  constructor(
    private readonly inventory: InventoryRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async getAvailability(variantId: string) {
    return this.availability(await this.requireLevel(variantId));
  }

  async adjust(variantId: string, actorUserId: string, dto: { delta: number; reason: AdjustmentReason; note?: string }) {
    if (!Number.isInteger(dto.delta) || dto.delta === 0) {
      // 409 is kept on purpose to preserve the existing status (refactor-only).
      throw new ConflictError('Delta must be a non-zero integer');
    }
    return this.transactionRunner.run(async () => {
      const inventory = await this.requireLevel(variantId, true);
      const available = inventory.quantity - inventory.reservedQuantity;
      if (dto.delta < 0 && Math.abs(dto.delta) > available) {
        throw new ConflictError(`Maximum decrease is ${available}`);
      }
      const afterQuantity = inventory.quantity + dto.delta;
      if (afterQuantity < 0) throw new ConflictError('Inventory cannot become negative');

      await this.inventory.setQuantity(variantId, afterQuantity);
      await this.inventory.addMovement({
        variantId,
        type: adjustmentMovementType(dto.reason),
        actorUserId,
        reason: dto.reason,
        note: dto.note ?? null,
        orderId: null,
        quantityDelta: dto.delta,
        beforeQuantity: inventory.quantity,
        afterQuantity,
        beforeReserved: inventory.reservedQuantity,
        afterReserved: inventory.reservedQuantity,
      });
      return this.availability({ ...inventory, quantity: afterQuantity });
    });
  }

  async createCount(variantId: string, actorUserId: string, dto: { physicalCount: number }) {
    return this.transactionRunner.run(async () => {
      const inventory = await this.requireLevel(variantId, true);
      const awaitingQuantity = await this.inventory.sumAwaitingQuantity(variantId);
      return this.inventory.createStockCount({
        variantId,
        actorUserId,
        physicalCount: dto.physicalCount,
        onShelfAtCount: inventory.quantity,
        awaitingAtCount: awaitingQuantity,
        discrepancy: dto.physicalCount - inventory.quantity - awaitingQuantity,
      });
    });
  }

  async confirmCount(countId: string, actorUserId: string) {
    return this.transactionRunner.run(async () => {
      const found = await this.inventory.findStockCount(countId);
      if (!found) throw new NotFoundError('Stock count not found');
      if (found.confirmedAt) return found;

      // Every confirm of a count takes this row lock first, so concurrent confirms are serialized.
      // The count is read again after the lock: the first read can be stale once the lock is granted.
      const inventory = await this.requireLevel(found.variantId, true);
      const count = await this.inventory.findStockCount(countId);
      if (!count) throw new NotFoundError('Stock count not found');
      if (count.confirmedAt) return count;

      const awaitingQuantity = await this.inventory.sumAwaitingQuantity(count.variantId);
      const expectedQuantity = inventory.quantity + awaitingQuantity;
      const delta = count.physicalCount - expectedQuantity;
      const available = inventory.quantity - inventory.reservedQuantity;
      if (delta < 0 && Math.abs(delta) > available) {
        throw new ConflictError(`Maximum decrease is ${available}`);
      }
      if (inventory.quantity + delta < 0) throw new ConflictError('Confirmed count cannot create negative inventory');

      // Confirm first: the conditional update is the guard, so nothing is written when the count was already confirmed.
      const confirmed = await this.inventory.confirmStockCount(countId, {
        onShelfAtCount: inventory.quantity,
        awaitingAtCount: awaitingQuantity,
        discrepancy: delta,
        confirmedAt: new Date(),
      });
      if (!confirmed) {
        const stored = await this.inventory.findStockCount(countId);
        if (!stored) throw new NotFoundError('Stock count not found');
        return stored;
      }

      await this.inventory.setQuantity(count.variantId, inventory.quantity + delta);
      await this.inventory.addMovement({
        variantId: count.variantId,
        type: 'STOCK_COUNT',
        actorUserId,
        reason: 'COUNT_CORRECTION',
        note: `Stock count confirmation ${count.id}`,
        orderId: null,
        quantityDelta: delta,
        beforeQuantity: inventory.quantity,
        afterQuantity: inventory.quantity + delta,
        beforeReserved: inventory.reservedQuantity,
        afterReserved: inventory.reservedQuantity,
      });
      return confirmed;
    });
  }

  private async requireLevel(variantId: string, lockForUpdate = false): Promise<InventoryLevel> {
    const [inventory] = await this.inventory.findLevels([variantId], { lockForUpdate });
    if (!inventory) throw new NotFoundError('Inventory not found');
    return inventory;
  }

  private availability(inventory: { quantity: number; reservedQuantity: number }) {
    // BR-INV-02: Số lượng bán được không bao giờ âm; cũng là mức giảm tối đa (BR-INV-11).
    const available = Math.max(0, inventory.quantity - inventory.reservedQuantity);
    return {
      stockQuantity: inventory.quantity,
      reservedQuantity: inventory.reservedQuantity,
      availableQuantity: available,
      maximumDecrease: available,
    };
  }
}
