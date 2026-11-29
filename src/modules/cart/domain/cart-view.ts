import type { Cart, CartItem, CartItemView, CartView } from '#src/modules/cart/domain/cart.model.js';

/** Phần Biến thể mà giỏ cần để hiển thị một dòng (từ `CatalogService.getVariantSummaries`). */
export interface VariantPricing {
  id: string;
  sku: string;
  productName: string;
  price: bigint;
  salePrice: bigint | null;
}

/** Dựng giỏ hiển thị: giá hiện hành là Giá khuyến mãi đang chạy nếu có, không thì giá gốc. */
export function buildCartView(cart: Cart, items: CartItem[], variants: Map<string, VariantPricing>): CartView {
  const lines: CartItemView[] = [];
  for (const item of items) {
    const variant = variants.get(item.variantId);
    if (!variant) continue;
    const regularPrice = Number(variant.price);
    const unitPrice = variant.salePrice === null ? regularPrice : Number(variant.salePrice);
    const snapshot = item.priceSnapshot === null ? null : Number(item.priceSnapshot);
    lines.push({
      id: item.id,
      variantId: item.variantId,
      sku: variant.sku,
      productName: variant.productName,
      quantity: item.quantity,
      regularPrice,
      unitPrice,
      lineTotal: unitPrice * item.quantity,
      priceChanged: snapshot !== null && snapshot !== unitPrice,
    });
  }
  return {
    id: cart.id,
    sessionId: cart.sessionId,
    status: cart.status,
    expiresAt: cart.expiresAt,
    items: lines,
    subtotal: lines.reduce((sum, line) => sum + line.lineTotal, 0),
  };
}
