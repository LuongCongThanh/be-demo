import { randomInt } from 'node:crypto';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { distributeDiscount } from '#src/modules/checkout/models/checkout-pricing.js';
import type { CheckoutInput, CheckoutLine, NewOrderItem, OrderConfirmation, PlacedOrder } from '#src/modules/checkout/models/checkout.model.js';

const ORDER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Body Tính thử như checkout nhận: cùng trường với `CheckoutInput` nhưng chưa trim/chuẩn hoá. */
export type CheckoutRequest = CheckoutInput;

export function normalizeInput(dto: CheckoutRequest): CheckoutInput {
  const items = dto.items
    .map(({ variantId, quantity }) => ({ variantId, quantity }))
    .sort((left, right) => left.variantId.localeCompare(right.variantId));
  if (new Set(items.map(({ variantId }) => variantId)).size !== items.length) {
    throw new InvalidInputError('Each variant may appear only once in checkout');
  }

  const contactName = dto.contactName.trim();
  const contactPhone = dto.contactPhone.trim();
  const shippingProvinceCode = dto.shippingProvinceCode.trim();
  const shippingWardCode = dto.shippingWardCode.trim();
  const shippingAddress = dto.shippingAddress.trim();
  if (!contactName || !contactPhone || !shippingProvinceCode || !shippingWardCode || !shippingAddress) {
    throw new InvalidInputError('Contact and delivery address fields are required');
  }

  return {
    items,
    contactName,
    contactPhone,
    ...(dto.contactEmail ? { contactEmail: dto.contactEmail.trim().toLowerCase() } : {}),
    shippingProvinceCode,
    shippingWardCode,
    shippingAddress,
    ...(dto.voucherCode ? { voucherCode: dto.voucherCode.trim().toUpperCase() } : {}),
  };
}

export function normalizeIdempotencyKey(value: string | undefined): string {
  const key = value?.trim();
  if (!key) throw new InvalidInputError('Idempotency-Key header is required');
  if (key.length > 255) throw new InvalidInputError('Idempotency-Key must be at most 255 characters');
  return key;
}

/** Tiền VND phải là số nguyên an toàn của JS để đưa vào hợp đồng API dạng number. */
export function safeAmount(value: bigint): number {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount)) {
    throw new InvalidInputError('Checkout amounts exceed the supported numeric range');
  }
  return amount;
}

/** Số lần sinh Mã đơn tối đa trong một request đặt đơn (04-data-flows §7). */
export const MAX_ORDER_NUMBER_ATTEMPTS = 3;

export function newOrderNumber(now = new Date()): string {
  const month = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = Array.from({ length: 6 }, () => ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)]).join('');
  return `FS${month}-${suffix}`;
}

/** Dòng đơn chụp từ Tính thử, chia giảm giá Voucher theo dòng (BR-ORD, ADR-0012). */
export function buildOrderItems(lines: CheckoutLine[], discount: number): NewOrderItem[] {
  const discountShares = distributeDiscount(lines, discount);
  return lines.map((line, index) => ({
    variantId: line.variantId,
    productName: line.productName,
    sku: line.sku,
    sizeName: line.sizeName,
    colorName: line.colorName,
    listPrice: BigInt(line.listPrice),
    unitPrice: BigInt(line.unitPrice),
    quantity: line.quantity,
    lineTotal: BigInt(line.lineTotal),
    voucherDiscount: BigInt(discountShares[index]),
  }));
}

/** Xác nhận đơn trả cho client và lưu để replay Idempotency-Key. */
export function toOrderConfirmation(order: PlacedOrder): OrderConfirmation {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    subtotal: Number(order.subtotal),
    discount: Number(order.discountAmount),
    shippingFee: Number(order.shippingFee),
    total: Number(order.total),
    placedAt: order.placedAt,
  };
}
