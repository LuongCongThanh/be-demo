import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, type Paginated } from '#src/common/pagination/paginate.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { isEffectivelyVisible } from '#src/modules/catalog/category/models/tree/category-tree.js';
import { isInStock, type PricedProduct, type ProductSearch } from '#src/modules/catalog/product/models/product-search.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';

/** Một mục danh sách: Sản phẩm, giá danh sách và số liệu Hàng có sẵn (`undefined` khi Hàng có sẵn tắt), ảnh thẻ. */
export interface ProductListEntry {
  product: Product;
  prices: Pick<PricedProduct, 'minPrice' | 'maxPrice' | 'minRegularPrice' | 'maxDiscountPercent'>;
  /** Như chi tiết: khoảng Giá áp dụng (rỗng khi không bán Hàng có sẵn) và còn hàng. */
  readyToWear: { prices: number[]; inStock: boolean } | undefined;
  imageUrl: string | null;
}

/**
 * Danh sách storefront (US-101, US-102, US-103): lọc, tìm kiếm, sắp xếp trong `productSearchSql`, gồm cả Sản phẩm chỉ May
 * đo và Bộ vest (BR-CAT-27, BR-CAT-26.4). Tồn kho của cả trang đọc một lần qua `InventoryService`.
 */
@Injectable()
export class StorefrontProductListService {
  constructor(
    private readonly products: ProductStorefrontRepository,
    private readonly storage: ImageStorage,
    private readonly inventory: InventoryService,
    private readonly clock: Clock,
  ) {}

  async findAll(query: ProductSearch & { page: number; limit: number }): Promise<Paginated<ProductListEntry>> {
    if (query.categoryId) {
      const categories = await this.products.findCategoryVisibility();
      if (!isEffectivelyVisible(query.categoryId, new Map(categories.map((c) => [c.id, c])))) {
        throw new NotFoundError(`Category #${query.categoryId} not found`);
      }
    }
    const at = this.clock.now();
    return paginate(
      query.page,
      query.limit,
      ({ skip, take }) => this.page(query, at, skip, take),
      () => this.products.searchCount(query, at),
    );
  }

  private async page(query: ProductSearch, at: Date, skip: number, take: number): Promise<ProductListEntry[]> {
    const rows = await this.products.searchPage(query, at, skip, take);
    const [products, available] = await Promise.all([
      this.products.findWithCardImage(rows.map((row) => row.id)),
      this.availableVariants(rows.flatMap((row) => row.stockGroups.flat())),
    ]);
    const byId = new Map(products.map((product) => [product.id, product]));
    return rows.flatMap((row) => {
      const found = byId.get(row.id);
      if (!found) return [];
      const { images, ...product } = found;
      const { minPrice, maxPrice, minRegularPrice, maxDiscountPercent } = row;
      const prices = [row.readyToWearMinPrice, row.readyToWearMaxPrice].filter((price) => price !== null);
      return [
        {
          product,
          prices: { minPrice, maxPrice, minRegularPrice, maxDiscountPercent },
          readyToWear: product.readyToWearEnabled ? { prices, inStock: isInStock(row.stockGroups, available) } : undefined,
          imageUrl: images[0] ? this.storage.publicUrl(images[0].storageKey) : null,
        },
      ];
    });
  }

  private async availableVariants(variantIds: string[]): Promise<Set<string>> {
    if (variantIds.length === 0) return new Set();
    const levels = await this.inventory.getAvailability(variantIds);
    return new Set(levels.filter((level) => level.availableQuantity > 0).map((level) => level.variantId));
  }
}
