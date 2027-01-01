/** Dòng đơn theo bản chụp lúc đặt (ADR 0012). Tiền là số nguyên VND. */
export interface OrderLineSnapshot {
  id: string;
  variantId: string;
  listPrice: bigint;
  unitPrice: bigint;
  quantity: number;
  /** Phần Voucher phân bổ cho cả dòng. */
  voucherDiscount: bigint;
}

/** Phần của Đơn hàng mà Đổi trả và Hoàn tiền cần; đọc qua Port `OrderDirectory`, không đọc bảng `orders`. */
export interface OrderSnapshot {
  id: string;
  orderNumber: string;
  status: string;
  total: bigint;
  deliveredAt: Date | null;
  items: OrderLineSnapshot[];
}
