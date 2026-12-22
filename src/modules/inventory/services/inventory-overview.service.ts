import { Injectable } from '@nestjs/common';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { ActorDirectory } from '#src/modules/inventory/services/contracts/actor-directory.port.js';
import { InventoryRepository } from '#src/modules/inventory/services/contracts/inventory.repository.js';
import { VariantDirectory } from '#src/modules/inventory/services/contracts/variant-directory.port.js';
import type { MovementQuery, MovementRow, StockListQuery, StockRow } from '#src/modules/inventory/models/inventory-overview.model.js';
import { availableQuantity } from '#src/modules/inventory/models/inventory.model.js';

/** Đọc cho màn Tồn kho của Back-office: danh sách theo Biến thể (US-702) và sổ biến động (BR-INV-09). */
@Injectable()
export class InventoryOverviewService {
  constructor(
    private readonly inventory: InventoryRepository,
    private readonly variants: VariantDirectory,
    private readonly actors: ActorDirectory,
  ) {}

  /**
   * Lọc dưới ngưỡng ở `inventory`, tìm, sắp và phân trang ở `catalog` trong tập đó (ADR 0035), rồi điền mức tồn của
   * trang. Không lọc trên bộ nhớ sau khi phân trang.
   */
  async listStock({ q, availableBelow, page, limit }: StockListQuery): Promise<Paginated<StockRow>> {
    const variantIds = availableBelow === undefined ? undefined : await this.inventory.findVariantIdsAvailableBelow(availableBelow);
    if (variantIds?.length === 0) return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };

    const cards = await this.variants.search({ q, variantIds, page, limit });
    const ids = cards.data.map((card) => card.variantId);
    const [levels, awaiting] = await Promise.all([this.inventory.findLevels(ids), this.inventory.sumAwaitingQuantities(ids)]);
    const byVariant = new Map(levels.map((level) => [level.variantId, level]));
    const data = cards.data.map((card) => {
      const level = byVariant.get(card.variantId) ?? { quantity: 0, reserved: 0 };
      return {
        ...card,
        stockQuantity: level.quantity,
        // Tổng Giữ hàng ACTIVE còn hạn (ADR 0003, Ticket 88 Q1).
        reservedQuantity: level.reserved,
        awaitingDispatchQuantity: awaiting.get(card.variantId) ?? 0,
        // BR-INV-02: không bao giờ âm.
        availableQuantity: availableQuantity(level),
      };
    });
    return { data, meta: cards.meta };
  }

  /** Sổ biến động, mới nhất trước, kèm SKU (`catalog`) và họ tên người thực hiện (`user-profile`). */
  async listMovements(query: MovementQuery): Promise<Paginated<MovementRow>> {
    const movements = await this.inventory.findMovements(query);
    const variantIds = [...new Set(movements.data.map((m) => m.variantId))];
    const actorIds = [...new Set(movements.data.flatMap((m) => (m.actorUserId ? [m.actorUserId] : [])))];
    const [cards, names] = await Promise.all([
      variantIds.length ? this.variants.describe(variantIds) : Promise.resolve([]),
      actorIds.length ? this.actors.fullNamesOf(actorIds) : Promise.resolve(new Map<string, string | null>()),
    ]);
    const skus = new Map(cards.map((card) => [card.variantId, card.sku]));
    const data = movements.data.map((m) => ({
      ...m,
      sku: skus.get(m.variantId) ?? null,
      actorName: m.actorUserId ? (names.get(m.actorUserId) ?? null) : null,
    }));
    return { data, meta: movements.meta };
  }
}
