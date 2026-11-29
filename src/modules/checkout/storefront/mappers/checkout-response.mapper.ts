import { DEFAULT_COD_LIMIT } from '#src/modules/checkout/domain/checkout-pricing.js';
import type { CheckoutQuoteResult, OrderConfirmation } from '#src/modules/checkout/domain/checkout.model.js';
import type { CheckoutQuoteResponseDto } from '#src/modules/checkout/storefront/dto/checkout-quote-response.dto.js';
import type { PlacedOrderResponseDto } from '#src/modules/checkout/storefront/dto/placed-order-response.dto.js';

export function toQuoteResponse({
  quoteId,
  calculation,
  expiresAt,
  voucherCode,
}: CheckoutQuoteResult): CheckoutQuoteResponseDto {
  return {
    quoteId,
    items: calculation.lines.map(({ reservedQuantity: _reserved, weightGrams: _weight, ...line }) => line),
    subtotal: calculation.subtotal,
    discount: calculation.discount,
    shippingFee: calculation.shippingFee,
    shippingFeeFallback: calculation.shippingFeeFallback,
    total: calculation.total,
    codAllowed: calculation.total <= DEFAULT_COD_LIMIT,
    ...(voucherCode ? { voucherCode } : {}),
    expiresAt,
  };
}

/** Replay trả lại JSON đã lưu (`placedAt` là chuỗi ISO); copy đúng trường và thứ tự nên body giống hệt lần đầu. */
export function toOrderResponse(order: OrderConfirmation): PlacedOrderResponseDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    total: order.total,
    placedAt: order.placedAt,
  };
}
