import type { Paginated } from '#src/common/pagination/paginate.js';
import type { InventoryMovement, MovementQuery } from '#src/modules/inventory/models/inventory-overview.model.js';
import type { ReservationReleaseStatus } from '#src/modules/inventory/models/inventory-reservation.model.js';
import type {
  InventoryLevel,
  NewInventoryMovement,
  NewStockCount,
  StockCount,
  StockCountConfirmation,
  StockLine,
} from '#src/modules/inventory/models/inventory.model.js';

/** Mọi đọc/ghi `inventory`, `inventory_reservations`, `inventory_movements`, `inventory_stock_counts`, `awaiting_dispatch_items`. */
export abstract class InventoryRepository {
  /**
   * Mức tồn kèm tổng Giữ hàng `ACTIVE` có `expires_at > clock_timestamp()`. Với `lockForUpdate`, khoá dòng theo
   * `variant_id` tăng dần trước khi đọc (chỉ có tác dụng trong giao dịch đang mở).
   */
  abstract findLevels(variantIds: string[], options?: { lockForUpdate?: boolean }): Promise<InventoryLevel[]>;
  /** Dòng tồn kho rỗng (tồn 0) cho Biến thể mới. */
  abstract createLevel(variantId: string): Promise<void>;
  abstract setQuantity(variantId: string, quantity: number): Promise<void>;
  /** Trừ `quantity` nếu `tồn >= quantity + Giữ hàng ACTIVE còn hạn` (một câu lệnh); trả `false` khi không đủ hàng. */
  abstract decrementIfSufficient(variantId: string, quantity: number): Promise<boolean>;
  abstract addMovement(movement: NewInventoryMovement): Promise<void>;
  abstract sumAwaitingQuantity(variantId: string): Promise<number>;
  /** Tổng Hàng chờ xuất theo Biến thể; Biến thể không có hàng chờ không có khoá. */
  abstract sumAwaitingQuantities(variantIds: string[]): Promise<Map<string, number>>;
  abstract addAwaitingDispatch(orderId: string, lines: StockLine[]): Promise<void>;
  /** Hàng chờ xuất còn lại của đơn, theo `variant_id` tăng dần. */
  abstract findAwaitingDispatch(orderId: string): Promise<StockLine[]>;
  abstract removeAwaitingDispatch(orderId: string): Promise<void>;
  /** Cộng `quantity` vào tồn của Biến thể (atomic increment). */
  abstract incrementQuantity(variantId: string, quantity: number): Promise<void>;
  abstract createStockCount(count: NewStockCount): Promise<StockCount>;
  abstract findStockCount(id: string): Promise<StockCount | null>;
  /** Xác nhận phiếu nếu còn `confirmedAt IS NULL`; trả `null` khi phiếu đã được xác nhận trước đó. */
  abstract confirmStockCount(id: string, confirmation: StockCountConfirmation): Promise<StockCount | null>;
  /** Một Giữ hàng `ACTIVE` mỗi dòng của đơn, cùng hạn `expiresAt` (BR-INV-05). */
  abstract createReservations(orderId: string, lines: StockLine[], expiresAt: Date): Promise<void>;
  /**
   * Khoá mọi Giữ hàng của đơn, rồi một câu `UPDATE … SET status = 'CONVERTED'` cho dòng `ACTIVE` chưa hết hạn, chỉ khi
   * mọi Biến thể của đơn còn đúng một dòng như vậy. Trả các dòng đã đổi theo `variant_id` tăng dần; `null` là thua
   * (không dòng nào đổi, 04-data-flows §3).
   */
  abstract convertActiveReservations(orderId: string): Promise<StockLine[] | null>;
  /** `ACTIVE → status` cho mọi Giữ hàng của đơn, ghi `resolved_at`; trả số dòng đã đổi (0 khi bên khác đã thắng). */
  abstract releaseActiveReservations(orderId: string, status: ReservationReleaseStatus): Promise<number>;
  /** Id Biến thể có Số lượng bán được (không âm) nhỏ hơn `threshold`. */
  abstract findVariantIdsAvailableBelow(threshold: number): Promise<string[]>;
  /** Sổ biến động theo bộ lọc, mới nhất trước (tie-breaker `id`), phân trang trong DB. */
  abstract findMovements(query: MovementQuery): Promise<Paginated<InventoryMovement>>;
}
