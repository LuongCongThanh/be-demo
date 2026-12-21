import type { AdjustmentReason, InventoryMovementType } from '#src/modules/inventory/models/inventory.model.js';

/** Size hoặc màu của một Biến thể. */
export interface VariantOption {
  id: string;
  code: string;
  name: string;
}

/** Biến thể như `catalog` mô tả (ADR 0035): đủ để hiện một dòng màn Tồn kho. */
export interface VariantCard {
  variantId: string;
  sku: string;
  productId: string;
  productName: string;
  status: string;
  size: VariantOption;
  color: VariantOption;
}

/** Tìm Biến thể: `q` là một phần SKU hoặc tên Sản phẩm; `variantIds` giới hạn tập tìm (không gửi thì không giới hạn). */
export interface VariantSearch {
  q?: string;
  variantIds?: string[];
  page: number;
  limit: number;
}

/** Một dòng màn Tồn kho (US-702 AC1). */
export interface StockRow extends VariantCard {
  stockQuantity: number;
  reservedQuantity: number;
  awaitingDispatchQuantity: number;
  availableQuantity: number;
}

/** Lọc màn Tồn kho; `availableBelow`: chỉ Biến thể có Số lượng bán được nhỏ hơn số này (US-702 AC2). */
export interface StockListQuery {
  q?: string;
  availableBelow?: number;
  page: number;
  limit: number;
}

/** Một dòng đã ghi của sổ biến động. */
export interface InventoryMovement {
  id: string;
  createdAt: Date;
  variantId: string;
  type: InventoryMovementType;
  quantityDelta: number;
  beforeQuantity: number;
  afterQuantity: number;
  reason: AdjustmentReason | null;
  note: string | null;
  orderId: string | null;
  actorUserId: string | null;
}

/** Lọc sổ biến động; `to` không tính. */
export interface MovementQuery {
  variantId?: string;
  from?: Date;
  to?: Date;
  type?: InventoryMovementType;
  page: number;
  limit: number;
}

/** Dòng sổ biến động kèm SKU và tên người thực hiện (null khi hệ thống tạo hoặc Tài khoản chưa có họ tên). */
export interface MovementRow extends InventoryMovement {
  sku: string | null;
  actorName: string | null;
}
