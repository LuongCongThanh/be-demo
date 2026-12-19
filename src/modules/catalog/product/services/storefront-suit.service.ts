import { Injectable } from '@nestjs/common';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { isReadyToWearSellable } from '#src/modules/catalog/product/models/product-offering.rules.js';
import { REQUIRED_SUIT_COMPONENT_TYPES } from '#src/modules/catalog/product/models/suit.rules.js';
import {
  ProductStorefrontRepository,
  type StorefrontSuitComponent,
} from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';

/** Các món đang bán của một Bộ vest và Biến thể nào còn hàng (Q2: không trả số tồn). */
export interface SuitComponentsOnSale {
  components: StorefrontSuitComponent[];
  /** id Biến thể → còn tồn khả dụng > 0. */
  inStock: Map<string, boolean>;
}

/**
 * Món của Bộ vest cho chi tiết công khai (US-104 AC5, BR-CAT-26.4). Storefront thêm từng Biến thể bằng API Giỏ hàng; Giỏ
 * hàng, Tính thử, Đơn hàng không biết đến Bộ vest (ADR 0020). `ProductService` gắn Giá áp dụng và map sang response.
 */
@Injectable()
export class StorefrontSuitService {
  constructor(
    private readonly products: ProductStorefrontRepository,
    private readonly inventory: InventoryService,
  ) {}

  /** Q8: Hàng có sẵn của Bộ vest không hợp lệ (thiếu Áo vest hoặc Quần âu bán được) thì không món nào được trả. */
  async componentsOnSale(suitId: string): Promise<SuitComponentsOnSale> {
    const sellable = (await this.products.findSuitComponents(suitId)).filter(({ product }) =>
      isReadyToWearSellable({ ...product, activeVariants: product.variants.length }),
    );
    if (!REQUIRED_SUIT_COMPONENT_TYPES.every((type) => sellable.some((component) => component.garmentType === type))) {
      return { components: [], inStock: new Map() };
    }
    const levels = await this.inventory.getAvailability(sellable.flatMap(({ product }) => product.variants.map((variant) => variant.id)));
    return { components: sellable, inStock: new Map(levels.map((level) => [level.variantId, level.availableQuantity > 0])) };
  }
}
