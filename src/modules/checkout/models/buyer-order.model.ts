import type { GoodsAtCancel, OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import type { OrderActor } from '#src/modules/checkout/models/order-transitions.js';

/** Một dòng trong danh sách đơn của Khách hàng (US-402 AC1). Tiền đã đổi sang number (VND). */
export interface BuyerOrderSummary {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  total: number;
  itemCount: number;
  placedAt: Date;
}

/** Dòng đơn hàng theo bản chụp lúc đặt (BR-ORD-02): không đọc lại catalog. */
export interface BuyerOrderLine {
  productName: string;
  sku: string;
  sizeName: string;
  colorName: string;
  listPrice: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  voucherDiscount: number;
}

export interface BuyerOrderDetail {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  placedAt: Date;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  shippingProvinceCode: string;
  shippingWardCode: string;
  shippingAddress: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  voucherCode: string | null;
  items: BuyerOrderLine[];
}

export interface BuyerOrderQuery {
  page: number;
  limit: number;
  status?: OrderStatus;
}

/** Đơn đã khoá để đổi trạng thái: chỉ những gì bảng chuyển cần. */
export interface LockedOrder {
  id: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
}

/** Cột ghi cùng lúc đổi trạng thái: giờ giao (T11), giờ Hoàn tất (T13), hàng khi huỷ đơn đang giao (T14). */
export interface OrderStatusEffects {
  deliveredAt?: Date;
  completedAt?: Date;
  goodsAtCancel?: GoodsAtCancel;
}

/** Một dòng `order_status_histories`. */
export interface NewOrderStatusChange {
  orderId: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  transition: string;
  actorType: OrderActor;
  actorUserId: string | null;
  reason: string | null;
}
