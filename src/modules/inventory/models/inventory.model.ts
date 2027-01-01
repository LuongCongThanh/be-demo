/** Tồn kho của một biến thể; `reserved` là tổng Giữ hàng `ACTIVE` còn hạn lúc đọc (ADR 0003). */
export interface InventoryLevel {
  variantId: string;
  quantity: number;
  reserved: number;
}

/** Số lượng bán được: Tồn kho trừ Giữ hàng còn hiệu lực, không bao giờ âm (BR-INV-02). */
export function availableQuantity(level: Pick<InventoryLevel, 'quantity' | 'reserved'>): number {
  return Math.max(0, level.quantity - level.reserved);
}

/** Phiếu kiểm kê; `confirmedAt` là `null` khi chưa xác nhận. */
export interface StockCount {
  id: string;
  variantId: string;
  actorUserId: string;
  physicalCount: number;
  onShelfAtCount: number;
  awaitingAtCount: number;
  discrepancy: number;
  confirmedAt: Date | null;
  createdAt: Date;
}

export interface NewStockCount {
  variantId: string;
  actorUserId: string;
  physicalCount: number;
  onShelfAtCount: number;
  awaitingAtCount: number;
  discrepancy: number;
}

export interface StockCountConfirmation {
  onShelfAtCount: number;
  awaitingAtCount: number;
  discrepancy: number;
  confirmedAt: Date;
}

/** Loại một dòng sổ biến động (11-database §4.5). */
export const INVENTORY_MOVEMENT_TYPES = [
  'RECEIPT',
  'ADJUSTMENT',
  'STOCK_COUNT',
  'SALE',
  'CANCEL_RESTOCK',
  'RETURN_RESTOCK',
  'RETURN_TO_SENDER',
] as const;
export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

/** Lý do cố định của Điều chỉnh tồn kho (US-701 AC2); `OTHER` bắt buộc kèm ghi chú. */
export const ADJUSTMENT_REASONS = ['RECEIPT', 'DAMAGED', 'SAMPLE', 'COUNT_CORRECTION', 'OTHER'] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

/** Loại movement của một lần Điều chỉnh tồn kho: Nhập kho là lý do `RECEIPT`, mọi lý do khác là `ADJUSTMENT`. */
export function adjustmentMovementType(reason: AdjustmentReason): InventoryMovementType {
  return reason === 'RECEIPT' ? 'RECEIPT' : 'ADJUSTMENT';
}

/** Một dòng sổ biến động tồn kho (chỉ thêm). `actorUserId` null khi hệ thống tạo (bán hàng khi đặt đơn). */
export interface NewInventoryMovement {
  variantId: string;
  type: InventoryMovementType;
  actorUserId: string | null;
  reason: AdjustmentReason | null;
  note: string | null;
  orderId: string | null;
  /** Đổi trả nhập lại hàng; chỉ có với `RETURN_RESTOCK`. */
  returnId?: string;
  quantityDelta: number;
  beforeQuantity: number;
  afterQuantity: number;
}

/** Dòng hàng cần trừ tồn và đưa vào hàng chờ xuất. */
export interface StockLine {
  variantId: string;
  quantity: number;
}

/** Nguồn của hàng trả về Kho: cả đơn Hoàn hàng (hoặc T14 chưa rời Kho), hay một Đổi trả của đơn khi có `returnId`. */
export interface RestockSource {
  orderId: string;
  returnId?: string;
}
