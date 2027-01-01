import { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';

/** Thông tin giao hàng Staff sửa được (BR-ORD-10.1); tỉnh/thành, phường/xã, dòng hàng và tiền không sửa được. */
export interface OrderContact {
  contactName: string;
  contactPhone: string;
  shippingAddress: string;
}

export type OrderContactPatch = Partial<OrderContact>;

/** Đơn đã khoá để sửa thông tin giao hàng. */
export interface LockedOrderContact extends OrderContact {
  status: OrderStatus;
}

const EDITABLE: ReadonlySet<OrderStatus> = new Set([OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PACKING]);

/** Trạng thái còn sửa được; `PACKING` còn đòi chưa có Vận đơn đang tạo hay đã tạo (business/05 §4.8). */
export function isContactEditable(status: OrderStatus): boolean {
  return EDITABLE.has(status);
}

/** Giá trị cũ và mới của đúng những trường đổi (BR-ORD-10.3); `null` khi không trường nào đổi. */
export function diffContact(current: OrderContact, patch: OrderContactPatch): { before: OrderContactPatch; after: OrderContactPatch } | null {
  const before: OrderContactPatch = {};
  const after: OrderContactPatch = {};
  for (const field of ['contactName', 'contactPhone', 'shippingAddress'] as const) {
    const value = patch[field];
    if (value === undefined || value === current[field]) continue;
    before[field] = current[field];
    after[field] = value;
  }
  return Object.keys(after).length > 0 ? { before, after } : null;
}
