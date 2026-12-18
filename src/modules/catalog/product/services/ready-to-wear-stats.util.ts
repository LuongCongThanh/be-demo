import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import type { VariantStatus } from '#src/modules/catalog/product/models/product.model.js';
import type { ReadyToWearStats } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';

/**
 * Giá và "còn hàng" của Hàng có sẵn: chỉ Biến thể ACTIVE, còn hàng khi ít nhất một Biến thể có tồn khả dụng > 0 (qua
 * `InventoryService`). `priceOf` chọn giá hiển thị (Giá áp dụng ở storefront, Giá bán ở Admin).
 */
export async function readyToWearStats<V extends { id: string; status?: VariantStatus }>(
  inventory: InventoryService,
  variants: V[],
  priceOf: (variant: V) => number,
): Promise<ReadyToWearStats> {
  const active = variants.filter((variant) => (variant.status ?? 'ACTIVE') === 'ACTIVE');
  if (active.length === 0) return { prices: [], inStock: false };
  const levels = await inventory.getAvailability(active.map((variant) => variant.id));
  return { prices: active.map(priceOf), inStock: levels.some((level) => level.availableQuantity > 0) };
}
