import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { paginate, Paginated } from '#src/common/pagination/paginate.js';
import { PricingService } from '#src/modules/catalog/pricing/services/pricing.service.js';
import { ProductStorefrontRepository } from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import { ReadyToWearStatsService } from '#src/modules/catalog/product/services/ready-to-wear-stats.service.js';
import { AdminProductFabricService } from '#src/modules/catalog/product/services/admin-product-fabric.service.js';
import { bespokeOptionSet } from '#src/modules/catalog/product/models/bespoke-options.js';
import type { Product, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import type {
  BespokeOptions,
  PricedVariant,
  StorefrontProductDetail,
  SuitComponentDetail,
} from '#src/modules/catalog/product/models/product-detail.js';
import { StyleOptionService } from '#src/modules/catalog/style-option/services/style-option.service.js';
import { StorefrontSuitService } from '#src/modules/catalog/product/services/storefront-suit.service.js';
import { sumSuitStats } from '#src/modules/catalog/product/models/suit.rules.js';
import type { ReadyToWearStats } from '#src/modules/catalog/product/models/ready-to-wear-stats.js';

/**
 * Storefront (công khai): chi tiết và Biến thể; danh sách ở `StorefrontProductListService`. Chỉ thấy sản phẩm ACTIVE cùng biến thể ACTIVE.
 * DRAFT/ARCHIVED → 404 như không tồn tại. Back-office đọc qua
 * AdminProductService. Cũng là service công khai của feature cho feature khác (`assertFabricHideAllowed`).
 */
@Injectable()
export class ProductService {
  constructor(
    private readonly products: ProductStorefrontRepository,
    private readonly pricing: PricingService,
    private readonly readyToWearStats: ReadyToWearStatsService,
    private readonly productFabrics: AdminProductFabricService,
    private readonly styles: StyleOptionService,
    private readonly suits: StorefrontSuitService,
    private readonly clock: Clock,
  ) {}

  /** BR-CAT-20.5 cho feature fabric: gọi trong giao dịch, sau khi Vải đã ghi ẩn; xem `AdminProductFabricService`. */
  assertFabricHideAllowed(fabricId: string): Promise<void> {
    return this.productFabrics.assertFabricHideAllowed(fabricId);
  }

  findOne(id: string): Promise<StorefrontProductDetail> {
    return this.findDetail({ id }, `#${id}`);
  }

  /** Storefront dùng slug trong URL trang chi tiết. */
  findOneBySlug(slug: string): Promise<StorefrontProductDetail> {
    return this.findDetail({ slug }, `"${slug}"`);
  }

  private async findDetail(where: { id: string } | { slug: string }, label: string): Promise<StorefrontProductDetail> {
    const product = await this.products.findVisibleWithDetails(where);
    if (!product) {
      throw new NotFoundError(`Product ${label} not found`);
    }
    // Tắt Hàng có sẵn thì Storefront không bán Biến thể nào (BR-CAT-01/02): trả mảng rỗng.
    const variants = await this.withEffectivePrices(product.readyToWearEnabled ? product.variants : []);
    // Bộ vest không có Biến thể: giá và còn hàng tính từ các món (BR-CAT-26.4, Q3).
    const suit = product.readyToWearEnabled && product.garmentType === 'SUIT' ? await this.suitComponents(product.id) : null;
    const stats = product.readyToWearEnabled
      ? (suit?.stats ?? (await this.readyToWearStats.of(variants, (variant) => variant.effectivePrice)))
      : undefined;
    return {
      ...product,
      variants,
      stats,
      bespokeOptions: product.bespokeEnabled ? await this.bespokeOptions(product) : null,
      suitComponents: suit?.components ?? [],
    };
  }

  /** US-104 AC5, BR-CAT-26.4, Q3: các món đang bán kèm Giá áp dụng, còn hàng; giá Bộ vest là tổng các món. */
  private async suitComponents(suitId: string): Promise<{ components: SuitComponentDetail[]; stats: ReadyToWearStats }> {
    const { components, inStock } = await this.suits.componentsOnSale(suitId);
    const variants = await this.withEffectivePrices(components.flatMap(({ product }) => product.variants));
    const details = components.map(({ garmentType, product: { variants: _all, ...product } }) => {
      const own = variants
        .filter((variant) => variant.productId === product.id)
        .map((variant) => ({ ...variant, inStock: inStock.get(variant.id) ?? false }));
      const stats = { prices: own.map((variant) => variant.effectivePrice), inStock: own.some((variant) => variant.inStock) };
      return { garmentType, product, stats, variants: own };
    });
    return { components: details, stats: sumSuitStats(details.map(({ stats }) => stats)) };
  }

  /** US-104 AC4, BR-CAT-25.1: chỉ mục đang hiện; Vải lấy từ danh sách của Sản phẩm. */
  private async bespokeOptions(product: Product): Promise<BespokeOptions> {
    const { fits, styleKind } = bespokeOptionSet(product.garmentType);
    const [fabrics, styles] = await Promise.all([
      this.products.findVisibleFabrics(product.id),
      styleKind ? this.styles.listVisible(styleKind) : null,
    ]);
    return { fits, styleKind, fabrics, styles };
  }

  private async withEffectivePrices(variants: VariantWithOptions[]): Promise<PricedVariant[]> {
    const active = await this.pricing.findActiveSalePrices(
      variants.map((v) => v.id),
      this.clock.now(),
    );
    return variants.map((variant) => {
      const sale = active.get(variant.id);
      return {
        ...variant,
        effectivePrice: sale?.price ?? Number(variant.price),
        salePrice: sale ? { price: sale.price, endsAt: sale.endsAt } : null,
      };
    });
  }

  async findAllVariants(productId: string, { page, limit }: { page: number; limit: number }): Promise<Paginated<VariantWithOptions>> {
    await this.assertVisible(productId);
    return paginate(
      page,
      limit,
      ({ skip, take }) => this.products.findVisibleVariants(productId, skip, take),
      () => this.products.countVisibleVariants(productId),
    );
  }

  async findOneVariant(productId: string, variantId: string): Promise<VariantWithOptions> {
    const variant = await this.products.findVisibleVariant(productId, variantId);
    if (!variant) {
      throw new NotFoundError(`Variant #${variantId} not found on product #${productId}`);
    }
    return variant;
  }

  private async assertVisible(productId: string): Promise<void> {
    if (!(await this.products.isVisible(productId))) {
      throw new NotFoundError(`Product #${productId} not found`);
    }
  }
}
