import type { GoodsAtCancel, OrderStatus } from '#src/modules/checkout/models/checkout.model.js';

/** Dòng đơn theo bản chụp lúc đặt, đủ để tính Đổi trả và nhập lại hàng. Tiền là số nguyên VND. */
export interface OrderLineSnapshot {
  id: string;
  variantId: string;
  listPrice: bigint;
  unitPrice: bigint;
  quantity: number;
  voucherDiscount: bigint;
}

export interface OrderSnapshot {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: bigint;
  deliveredAt: Date | null;
  goodsAtCancel: GoodsAtCancel | null;
  restockedAt: Date | null;
  items: OrderLineSnapshot[];
}

/**
 * Đơn có hàng chờ Quản lý shop xác nhận nhập lại Tồn kho (US-607): Hoàn hàng (T12), hoặc huỷ T14 khi hàng chưa rời Kho. Huỷ
 * trước Bàn giao đã trả hàng ngay (BR-INV-07); hàng mất, hư không nhập lại.
 */
export function isAwaitingRestock({ status, goodsAtCancel, restockedAt }: Pick<OrderSnapshot, 'status' | 'goodsAtCancel' | 'restockedAt'>): boolean {
  if (restockedAt) return false;
  return status === 'RETURNED_TO_SENDER' || (status === 'CANCELLED' && goodsAtCancel === 'NOT_LEFT_WAREHOUSE');
}
