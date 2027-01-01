import { Injectable } from '@nestjs/common';
import { ConflictError, InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { availableQuantity, type InventoryMovementType, type RestockSource, type StockLine } from '#src/modules/inventory/models/inventory.model.js';
import {
  RESERVATION_RELEASE_STATUSES,
  type ReservationConversion,
  type ReservationReleaseStatus,
  type StockShortage,
} from '#src/modules/inventory/models/inventory-reservation.model.js';

export interface VariantAvailability {
  variantId: string;
  quantity: number;
  availableQuantity: number;
}

/** Thiếu hàng khi Giữ hàng (BR-INV-06): `shortages` là mỗi Biến thể thiếu kèm Số lượng bán được còn lại. */
export class InsufficientStockError extends ConflictError {
  constructor(readonly shortages: StockShortage[]) {
    super(`Insufficient stock for variant ${shortages.map((shortage) => `${shortage.variantId} (${shortage.available} available)`).join(', ')}`);
  }
}

/** `quantity` phải là số nguyên dương và mỗi Biến thể chỉ một dòng; sai ném `InvalidInputError`. */
function assertValidLines(lines: StockLine[]): void {
  const seen = new Set<string>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new InvalidInputError(`Quantity must be a positive integer for variant ${line.variantId}`);
    }
    if (seen.has(line.variantId)) throw new InvalidInputError(`Duplicate variant ${line.variantId} in lines`);
    seen.add(line.variantId);
  }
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
   * - Variant chưa có dòng `inventory` trả `quantity`/`availableQuantity` = 0/0.
   * - `availableQuantity = max(0, quantity - tổng Giữ hàng ACTIVE còn hạn)` (BR-INV-02, không bao giờ âm).
   * - `lockForUpdate` chỉ dùng trong `TransactionRunner.run()`; ngoài giao dịch sẽ ném lỗi (lỗi lập trình).
   *   Các dòng được khoá theo `variant_id` tăng dần để tránh deadlock.
   */
  async getAvailability(variantIds: string[], options?: { lockForUpdate?: boolean }): Promise<VariantAvailability[]> {
    const levels = await this.inventory.findLevels(variantIds, options);
    const byVariant = new Map(levels.map((level) => [level.variantId, level]));
    return variantIds.map((variantId) => {
      const level = byVariant.get(variantId);
      return { variantId, quantity: level?.quantity ?? 0, availableQuantity: level ? availableQuantity(level) : 0 };
    });
  }

  /**
   * Tạo dòng tồn kho rỗng (`quantity` = 0) cho Biến thể vừa tạo. Catalog gọi trong cùng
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
    assertValidLines(lines);
    await this.transactionRunner.run(() => this.deductForOrder(orderId, lines));
  }

  /**
   * Giữ hàng cho đơn online (T1, BR-INV-05): khoá dòng tồn theo `variant_id` tăng dần, kiểm Số lượng bán được rồi tạo
   * một Giữ hàng `ACTIVE` mỗi dòng, hết hạn lúc `expiresAt` (caller tính). Chạy trong giao dịch của caller nếu có.
   * Thiếu hàng ném `InsufficientStockError` (một `ConflictError`) kèm mọi Biến thể thiếu, không tạo Giữ hàng nào.
   */
  async reserve(orderId: string, lines: StockLine[], expiresAt: Date): Promise<void> {
    assertValidLines(lines);
    await this.transactionRunner.run(async () => {
      const variantIds = lines.map((line) => line.variantId).sort();
      const levels = await this.inventory.findLevels(variantIds, { lockForUpdate: true });
      const byVariant = new Map(levels.map((level) => [level.variantId, level]));
      const shortages = lines.flatMap((line) => {
        const level = byVariant.get(line.variantId);
        const available = level ? availableQuantity(level) : 0;
        return available < line.quantity ? [{ variantId: line.variantId, available }] : [];
      });
      if (shortages.length > 0) throw new InsufficientStockError(shortages);
      await this.inventory.createReservations(orderId, lines, expiresAt);
    });
  }

  /**
   * Thanh toán thành công (T3, 04-data-flows §3): đổi mọi Giữ hàng `ACTIVE` còn hạn của đơn thành `CONVERTED` trong một
   * câu có điều kiện, rồi trừ Tồn kho, ghi movement `SALE` và Hàng chờ xuất như `commitStockForOrder`.
   * `{ converted: false }` khi thua (đã hết hạn, đã release, hoặc thiếu dòng): không đổi gì, caller xử lý tiếp.
   */
  async convertReservations(orderId: string): Promise<ReservationConversion> {
    return this.transactionRunner.run(async () => {
      const lines = await this.inventory.convertActiveReservations(orderId);
      if (!lines) return { converted: false };
      await this.deductForOrder(orderId, lines);
      return { converted: true };
    });
  }

  /**
   * Kết thúc Giữ hàng không thành bán (T4 hết hạn `EXPIRED`, T5 huỷ `RELEASED`): `ACTIVE → status` có điều kiện, ghi
   * `resolved_at`. Trả số dòng đã đổi; 0 khi bên chuyển đổi đã thắng trên cùng dòng.
   */
  async releaseReservations(orderId: string, status: ReservationReleaseStatus): Promise<number> {
    if (!RESERVATION_RELEASE_STATUSES.includes(status)) throw new InvalidInputError(`Cannot release reservations as ${String(status)}`);
    return this.transactionRunner.run(() => this.inventory.releaseActiveReservations(orderId, status));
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
      await this.addBack(lines, { type: 'CANCEL_RESTOCK', orderId, actorUserId });
      await this.inventory.removeAwaitingDispatch(orderId);
    });
  }

  /**
   * Hàng trả về Kho mà Quản lý shop xác nhận nhập lại (BR-INV-08): mỗi Biến thể cộng lại và ghi một movement gắn đơn,
   * `RETURN_TO_SENDER` cho đơn Hoàn hàng, `RETURN_RESTOCK` kèm `returnId` cho Đổi trả. Không tự chống lặp: caller đổi trạng
   * thái đơn hoặc Đổi trả có điều kiện trong cùng giao dịch.
   */
  async restockReturned({ orderId, returnId }: RestockSource, lines: StockLine[], actorUserId: string): Promise<void> {
    assertValidLines(lines);
    const type = returnId ? 'RETURN_RESTOCK' : 'RETURN_TO_SENDER';
    await this.transactionRunner.run(() => this.addBack(lines, { type, orderId, actorUserId, ...(returnId ? { returnId } : {}) }));
  }

  /**
   * Hàng đã giao cho GHN (T10, BR-INV-10): xoá Hàng chờ xuất của đơn, Tồn kho không đổi vì đã trừ lúc đặt. Gọi lặp
   * không làm gì thêm.
   */
  async clearAwaitingDispatch(orderId: string): Promise<void> {
    await this.inventory.removeAwaitingDispatch(orderId);
  }

  /** Trong giao dịch đang mở: khoá dòng tồn theo `variant_id`, cộng lại và ghi một movement mỗi Biến thể (BR-INV-09). */
  private async addBack(
    lines: StockLine[],
    movement: { type: InventoryMovementType; orderId: string; returnId?: string; actorUserId: string | null },
  ): Promise<void> {
    const levels = await this.inventory.findLevels(
      lines.map((line) => line.variantId),
      { lockForUpdate: true },
    );
    const byVariant = new Map(levels.map((level) => [level.variantId, level]));
    for (const line of lines) {
      const level = byVariant.get(line.variantId);
      // Hàng đã bán luôn có dòng tồn; thiếu là lỗi dữ liệu, không phải lỗi nghiệp vụ.
      if (!level) throw new Error(`Missing inventory level for variant ${line.variantId}`);
      await this.inventory.incrementQuantity(line.variantId, line.quantity);
      await this.inventory.addMovement({
        ...movement,
        variantId: line.variantId,
        reason: null,
        note: null,
        quantityDelta: line.quantity,
        beforeQuantity: level.quantity,
        afterQuantity: level.quantity + line.quantity,
      });
    }
  }

  /** Trong giao dịch đang mở: khoá dòng tồn, trừ có điều kiện, movement `SALE` mỗi Biến thể, rồi Hàng chờ xuất. */
  private async deductForOrder(orderId: string, lines: StockLine[]): Promise<void> {
    const levels = await this.inventory.findLevels(
      lines.map((line) => line.variantId),
      { lockForUpdate: true },
    );
    const byVariant = new Map(levels.map((level) => [level.variantId, level]));
    for (const line of lines) {
      const level = byVariant.get(line.variantId);
      const done = level ? await this.inventory.decrementIfSufficient(line.variantId, line.quantity) : false;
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
      });
    }
    await this.inventory.addAwaitingDispatch(orderId, lines);
  }
}
