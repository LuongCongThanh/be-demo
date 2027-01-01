import type { BuyerOrderDetail, BuyerOrderLine } from '#src/modules/checkout/models/buyer-order.model.js';
import type { GoodsAtCancel, OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import type { OpenOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import type { OrderActor, StaffOrderAction } from '#src/modules/checkout/models/order-transitions.js';

/** Bộ lọc danh sách đơn của Quản lý shop (US-601). `from` gồm, `to` không gồm, theo `placed_at`. */
export interface AdminOrderQuery {
  page: number;
  limit: number;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  from?: Date;
  to?: Date;
  /** Mã đơn (không phân biệt hoa thường) hoặc số điện thoại liên hệ, khớp đúng. */
  q?: string;
  customerId?: string;
  /** Đơn có Cờ loại này chưa gỡ (US-601 AC2). */
  flag?: OrderFlagType;
  /** `true`: chỉ đơn có hàng chờ nhập lại Tồn kho (US-607). */
  awaitingRestock?: boolean;
}

/** Dòng danh sách đã chốt: Mã đơn, thời điểm đặt, tên và SĐT Buyer, tổng, trạng thái, phương thức thanh toán. */
export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  placedAt: Date;
  contactName: string;
  contactPhone: string;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
}

/** Một dòng `order_status_histories` đã ghi. */
export interface OrderStatusChange {
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  transition: string;
  actorType: OrderActor;
  actorUserId: string | null;
  reason: string | null;
  createdAt: Date;
}

/** Đơn như `checkout` lưu: chi tiết bản chụp lúc đặt, chủ đơn và lịch sử trạng thái, cũ nhất trước. */
export interface AdminOrderRecord extends Omit<BuyerOrderDetail, 'items'> {
  id: string;
  /** `id` để ghi nhận Đổi trả theo dòng (Ticket 34). */
  items: (BuyerOrderLine & { id: string })[];
  customerId: string | null;
  statusHistory: OrderStatusChange[];
  /** Cờ chưa gỡ, cũ nhất trước. */
  openFlags: OpenOrderFlag[];
  /** Staff xác nhận ở T14; `null` với mọi đơn khác. */
  goodsAtCancel: GoodsAtCancel | null;
  /** Lúc hàng của đơn được nhập lại Tồn kho (US-607); `null` khi chưa hoặc không có gì để nhập lại. */
  restockedAt: Date | null;
}

/** Chi tiết đơn cho back-office: lịch sử kèm họ tên người thực hiện, thao tác được phép và lịch sử Hoàn hàng COD. */
export interface AdminOrderDetail extends Omit<AdminOrderRecord, 'statusHistory'> {
  statusHistory: (OrderStatusChange & { actorName: string | null })[];
  allowedActions: StaffOrderAction[];
  /** Hàng đang chờ Quản lý shop xác nhận nhập lại (US-607). */
  awaitingRestock: boolean;
  /** Số đơn khác `RETURNED_TO_SENDER` cùng SĐT liên hệ (BR-ORD-11); `null` với đơn online. */
  previousReturnedToSenderCount: number | null;
}

/** Bản chụp đơn lúc đặt mà `fulfillment` cần để tạo Vận đơn GHN (Ticket 32). Tiền là VND. */
export interface OrderShipmentSource {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  total: number;
  contactName: string;
  contactPhone: string;
  shippingProvinceCode: string;
  shippingWardCode: string;
  shippingAddress: string;
  totalWeightGrams: number;
  items: { productName: string; sku: string; quantity: number; unitPrice: number }[];
}
