import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import type { StockLine } from '#src/modules/inventory/models/inventory.model.js';

export interface VariantAvailability {
  variantId: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
}

/** Class công khai duy nhất của `InventoryModule`: chỉ chứa hàm module khác cần. */
@Injectable()
export class InventoryService {
  constructor(
    private readonly inventory: InventoryRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /**
   * Trả một phần tử cho mỗi variant, theo thứ tự `variantIds`.
   * - Variant chưa có dòng `inventory` trả `quantity`/`reservedQuantity`/`availableQuantity` = 0/0/0.
   * - `availableQuantity = max(0, quantity - reservedQuantity)` (không bao giờ âm).
   * - `lockForUpdate` chỉ dùng trong `TransactionRunner.run()`; ngoài giao dịch sẽ ném lỗi (lỗi lập trình).
   *   Các dòng được khoá theo `variant_id` tăng dần để tránh deadlock.
   */
  async getAvailability(variantIds: string[], options?: { lockForUpdate?: boolean }): Promise<VariantAvailability[]> {
    const levels = await this.inventory.findLevels(variantIds, options);
    const byVariant = new Map(levels.map((level) => [level.variantId, level]));
    return variantIds.map((variantId) => {
      const quantity = byVariant.get(variantId)?.quantity ?? 0;
      const reservedQuantity = byVariant.get(variantId)?.reservedQuantity ?? 0;
      return { variantId, quantity, reservedQuantity, availableQuantity: Math.max(0, quantity - reservedQuantity) };
    });
  }

  /**
   * Tạo dòng tồn kho rỗng (`quantity`/`reservedQuantity` = 0) cho Biến thể vừa tạo. Catalog gọi trong cùng
   * `TransactionRunner.run()` với việc tạo Biến thể để hai dòng cùng tồn tại hoặc cùng không.
   */
  async createEmptyLevel(variantId: string): Promise<void> {
    await this.inventory.createLevel(variantId);
  }

  /**
   * Trừ tồn có điều kiện đủ hàng, ghi một movement `SALE` mỗi Biến thể, rồi ghi hàng chờ xuất của đơn, trong một giao dịch.
   * Khoá các dòng theo `variant_id` tăng dần. Thiếu hàng ném `ConflictError`; `quantity` không phải
   * số nguyên dương hoặc `variantId` trùng trong `lines` ném `InvalidInputError`.
   */
  async commitStockForOrder(orderId: string, lines: StockLine[]): Promise<void> {
    const seen = new Set<string>();
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new InvalidInputError(`Quantity must be a positive integer for variant ${line.variantId}`);
      }
      if (seen.has(line.variantId)) throw new InvalidInputError(`Duplicate variant ${line.variantId} in lines`);
      seen.add(line.variantId);
    }
    await this.transactionRunner.run(async () => {
      const levels = await this.inventory.findLevels(
        lines.map((line) => line.variantId),
        { lockForUpdate: true },
      );
      const byVariant = new Map(levels.map((level) => [level.variantId, level]));
      for (const line of lines) {
        const level = byVariant.get(line.variantId);
        const reserved = level?.reservedQuantity ?? 0;
        const done = level ? await this.inventory.decrementIfSufficient(line.variantId, line.quantity, reserved) : false;
        if (!level || !done) throw new ConflictError(`Insufficient stock for variant ${line.variantId}`);
        // BR-INV-09: mỗi lần trừ Tồn kho cho đơn ghi một movement SALE gắn đơn, trong cùng giao dịch.
        await this.inventory.addMovement({
          variantId: line.variantId,
          type: 'SALE',
          orderId,
          actorUserId: null,
          reason: null,
          note: null,
          quantityDelta: -line.quantity,
          beforeQuantity: level.quantity,
          afterQuantity: level.quantity - line.quantity,
          beforeReserved: reserved,
          afterReserved: reserved,
        });
      }
      await this.inventory.addAwaitingDispatch(orderId, lines);
    });
  }

  /**
   * Trả Hàng chờ xuất của đơn về Tồn kho khi đơn bị huỷ trước Đang giao (BR-INV-07): mỗi Biến thể cộng lại số chờ
   * xuất và ghi một movement `CANCEL_RESTOCK` gắn đơn (BR-INV-09), rồi xoá Hàng chờ xuất. Khoá các dòng tồn theo
   * `variant_id` tăng dần. Đơn không còn Hàng chờ xuất thì không làm gì, nên gọi lặp chỉ trả hàng một lần.
   * `actorUserId`: Quản lý shop huỷ đơn (ghi vào movement); Khách hàng tự huỷ để `null`.
   */
  async returnAwaitingDispatch(orderId: string, actorUserId: string | null = null): Promise<void> {
    await this.transactionRunner.run(async () => {
      const lines = await this.inventory.findAwaitingDispatch(orderId);
      if (lines.length === 0) return;
      const levels = await this.inventory.findLevels(
        lines.map((line) => line.variantId),
        { lockForUpdate: true },
      );
      const byVariant = new Map(levels.map((level) => [level.variantId, level]));
      for (const line of lines) {
        const level = byVariant.get(line.variantId);
        // Hàng chờ xuất luôn đi kèm dòng tồn (FK cùng Biến thể); thiếu là lỗi dữ liệu, không phải lỗi nghiệp vụ.
        if (!level) throw new Error(`Missing inventory level for variant ${line.variantId}`);
        await this.inventory.incrementQuantity(line.variantId, line.quantity);
        await this.inventory.addMovement({
          variantId: line.variantId,
          type: 'CANCEL_RESTOCK',
          orderId,
          actorUserId,
          reason: null,
          note: null,
          quantityDelta: line.quantity,
          beforeQuantity: level.quantity,
          afterQuantity: level.quantity + line.quantity,
          beforeReserved: level.reservedQuantity,
          afterReserved: level.reservedQuantity,
        });
      }
      await this.inventory.removeAwaitingDispatch(orderId);
    });
  }
}
