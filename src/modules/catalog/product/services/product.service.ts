import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, Paginated } from '#src/common/pagination/paginate.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { ImageStorage } from '#src/infrastructure/storage/storage.port.js';
import { isEffectivelyVisible } from '#src/modules/catalog/category/models/tree/category-tree.js';
import { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import type { PricedProduct, ProductSearch } from '#src/modules/catalog/product/models/product-search.js';
import type { ProductResponseDto } from '#src/modules/catalog/product/api/dto/product-response.dto.js';
import { toProductResponse } from '#src/modules/catalog/product/api/mappers/product-offering.mapper.js';
import { readyToWearStats } from '#src/modules/catalog/product/services/ready-to-wear-stats.util.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { toFabricResponse } from '#src/modules/catalog/fabric/api/mappers/fabric.mapper.js';
import { bespokeOptionSet } from '#src/modules/catalog/product/models/bespoke-options.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import type { BespokeOptionsResponseDto, StorefrontBespokeResponseDto } from '#src/modules/catalog/product/api/dto/bespoke-options-response.dto.js';
import { toStyleOptionResponse } from '#src/modules/catalog/style-option/api/mappers/style-option.mapper.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import type { ImageResponseDto } from '#src/modules/catalog/product/api/dto/image-response.dto.js';
import { toImageResponse } from '#src/modules/catalog/product/api/mappers/product-image.mapper.js';
import type { VariantResponseDto } from '#src/modules/catalog/product/api/dto/variant-response.dto.js';
import { toVariantResponse } from '#src/modules/catalog/product/api/mappers/variant-response.mapper.js';
import { StorefrontSuitService } from '#src/modules/catalog/product/services/storefront-suit.service.js';
import { sumSuitStats, type SuitComponentType, type SuitStats } from '#src/modules/catalog/product/models/suit.rules.js';
import type { StorefrontVariantResponseDto } from '#src/modules/catalog/product/storefront/dto/storefront-product-detail-response.dto.js';

/** Biến thể của một món Bộ vest kèm còn hàng hay không (Q2). */
type SuitComponentVariant = StorefrontVariantResponseDto & { inStock: boolean };
type SuitComponentDetail = Pick<ProductResponseDto, 'id' | 'name' | 'slug' | 'readyToWear'> & {
  garmentType: SuitComponentType;
  variants: SuitComponentVariant[];
};
type ProductDetail = ProductResponseDto & {
  bespoke: StorefrontBespokeResponseDto;
  variants: StorefrontVariantResponseDto[];
  images: ImageResponseDto[];
  suitComponents: SuitComponentDetail[];
};
export type ProductListItem = ProductResponseDto & Omit<PricedProduct, 'id'> & { imageUrl: string | null };

/**
 * Storefront (công khai): chỉ thấy sản phẩm ACTIVE cùng biến thể ACTIVE.
 * DRAFT/ARCHIVED → 404 như không tồn tại. Back-office đọc qua
 * AdminProductService. Cũng là service công khai của feature cho feature khác (`assertFabricHideAllowed`).
 */
@Injectable()
export class ProductService {
  constructor(
    private readonly products: ProductStorefrontRepository,
    private readonly pricing: PricingService,
    private readonly storage: ImageStorage,
    private readonly inventory: InventoryService,
    private readonly productFabrics: AdminProductFabricService,
    private readonly styles: StyleOptionService,
    private readonly suits: StorefrontSuitService,
  ) {}

  /** BR-CAT-20.5 cho feature fabric: gọi trong giao dịch, sau khi Vải đã ghi ẩn; xem `AdminProductFabricService`. */
  assertFabricHideAllowed(fabricId: string): Promise<void> {
    return this.productFabrics.assertFabricHideAllowed(fabricId);
  }

  /** Lọc, tìm kiếm, sắp xếp: xem `productSearchSql`. */
  async findAll(query: ProductSearch & { page: number; limit: number }): Promise<Paginated<ProductListItem>> {
    if (query.categoryId) {
      const categories = await this.products.findCategoryVisibility();
      if (!isEffectivelyVisible(query.categoryId, new Map(categories.map((c) => [c.id, c])))) {
        throw new NotFoundError(`Category #${query.categoryId} not found`);
      }
    }
    const at = new Date();
    return paginate(
      query.page,
      query.limit,
      async ({ skip, take }) => {
        const rows = await this.products.searchPage(query, at, skip, take);
        const products = await this.products.findWithCardImage(rows.map((r) => r.id));
        const byId = new Map(products.map((product) => [product.id, product]));
        return rows.flatMap(({ id, ...prices }) => {
          const found = byId.get(id);
          if (!found) return [];
          const { images, ...product } = found;
          const imageUrl = images[0] ? this.storage.publicUrl(images[0].storageKey) : null;
          return [{ ...toProductResponse(product), ...prices, imageUrl }];
        });
      },
      () => this.products.searchCount(query, at),
    );
  }

  findOne(id: string): Promise<ProductDetail> {
    return this.findDetail({ id }, `#${id}`);
  }

  /** Storefront dùng slug trong URL trang chi tiết. */
  findOneBySlug(slug: string): Promise<ProductDetail> {
    return this.findDetail({ slug }, `"${slug}"`);
  }

  private async findDetail(where: { id: string } | { slug: string }, label: string): Promise<ProductDetail> {
    const product = await this.products.findVisibleWithDetails(where);
    if (!product) {
      throw new NotFoundError(`Product ${label} not found`);
    }
    // Tắt Hàng có sẵn thì Storefront không bán Biến thể nào (BR-CAT-01/02): trả mảng rỗng.
    const sellable = product.readyToWearEnabled ? product.variants : [];
    const variants = await this.withEffectivePrices(sellable.map(toVariantResponse));
    // Bộ vest không có Biến thể: giá và còn hàng tính từ các món (BR-CAT-26.4, Q3).
    const suit = product.readyToWearEnabled && product.garmentType === 'SUIT' ? await this.suitComponents(product.id) : null;
    const stats = product.readyToWearEnabled
      ? (suit?.stats ?? (await readyToWearStats(this.inventory, variants, (variant) => variant.effectivePrice)))
      : undefined;
    const response = toProductResponse(product, stats);
    return {
      ...response,
      bespoke: { ...response.bespoke, options: product.bespokeEnabled ? await this.bespokeOptions(product) : null },
      variants,
      images: product.images.map((image) => toImageResponse(image, this.storage)),
      suitComponents: suit?.components ?? [],
    };
  }

  /** US-104 AC5, BR-CAT-26.4, Q3: các món đang bán kèm Giá áp dụng, còn hàng; giá Bộ vest là tổng các món. */
  private async suitComponents(suitId: string): Promise<{ components: SuitComponentDetail[]; stats: SuitStats }> {
    const { components, inStock } = await this.suits.componentsOnSale(suitId);
    const variants = await this.withEffectivePrices(components.flatMap(({ product }) => product.variants.map(toVariantResponse)));
    const details = components.map(({ garmentType, product }) => {
      const own = variants
        .filter((variant) => variant.productId === product.id)
        .map((variant) => ({ ...variant, inStock: inStock.get(variant.id) ?? false }));
      const stats = { prices: own.map((variant) => variant.effectivePrice), inStock: own.some((variant) => variant.inStock) };
      const { id, name, slug, readyToWear } = toProductResponse(product, stats);
      return { detail: { garmentType, id, name, slug, readyToWear, variants: own }, stats };
    });
    return { components: details.map(({ detail }) => detail), stats: sumSuitStats(details.map(({ stats }) => stats)) };
  }

  /** US-104 AC4, BR-CAT-25.1: chỉ mục đang hiện; Vải lấy từ danh sách của Sản phẩm. */
  private async bespokeOptions(product: Product): Promise<BespokeOptionsResponseDto> {
    const { fits, styleKind } = bespokeOptionSet(product.garmentType);
    const [fabrics, styles] = await Promise.all([
      this.products.findVisibleFabrics(product.id),
      styleKind ? this.styles.listVisible(styleKind) : null,
    ]);
    const styleResponses = styles?.map((style) => toStyleOptionResponse(style, this.storage)) ?? null;
    return {
      fabrics: fabrics.map((fabric) => toFabricResponse(fabric, this.storage)),
      fits,
      lapelStyles: styleKind === 'LAPEL' ? styleResponses : null,
      collarStyles: styleKind === 'COLLAR' ? styleResponses : null,
    };
  }

  private async withEffectivePrices(variants: VariantResponseDto[]): Promise<StorefrontVariantResponseDto[]> {
    const active = await this.pricing.findActiveSalePrices(
      variants.map((v) => v.id),
      new Date(),
    );
    return variants.map((variant) => {
      const sale = active.get(variant.id);
      return {
        ...variant,
        effectivePrice: sale?.price ?? variant.price,
        salePrice: sale ? { price: sale.price, endsAt: sale.endsAt } : null,
      };
    });
  }

  async findAllVariants(productId: string, { page, limit }: { page: number; limit: number }): Promise<Paginated<VariantResponseDto>> {
    await this.assertVisible(productId);
    const result = await paginate(
      page,
      limit,
      ({ skip, take }) => this.products.findVisibleVariants(productId, skip, take),
      () => this.products.countVisibleVariants(productId),
    );
    return { ...result, data: result.data.map(toVariantResponse) };
  }

  async findOneVariant(productId: string, variantId: string): Promise<VariantResponseDto> {
    const variant = await this.products.findVisibleVariant(productId, variantId);
    if (!variant) {
      throw new NotFoundError(`Variant #${variantId} not found on product #${productId}`);
    }
    return toVariantResponse(variant);
  }

  private async assertVisible(productId: string): Promise<void> {
    if (!(await this.products.isVisible(productId))) {
      throw new NotFoundError(`Product #${productId} not found`);
    }
  }
}
