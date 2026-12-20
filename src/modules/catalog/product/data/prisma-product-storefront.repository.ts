import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Fabric } from '#src/modules/catalog/fabric/models/fabric.model.js';
import type { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { NEWEST_FIRST } from '#src/common/pagination/paginate.js';
import {
  ProductStorefrontRepository,
  type CategoryVisibility,
  type StorefrontSuitComponent,
} from '#src/modules/catalog/product/services/contracts/product-storefront.repository.js';
import type { PricedProduct, ProductSearch } from '#src/modules/catalog/product/models/product-search.js';
import type { Product, ProductImage, ProductWithDetails, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import { IMAGE_ORDER, VARIANT_INCLUDE, VARIANT_ORDER } from '#src/modules/catalog/product/data/product-prisma.js';
import { sortSuitLinks, type SuitComponentType } from '#src/modules/catalog/product/models/suit.rules.js';
import { productSearchSql } from '#src/modules/catalog/product/data/product-search.query.js';

const VISIBLE_PRODUCT = { status: 'ACTIVE' } as const satisfies Prisma.ProductWhereInput;
const VISIBLE_VARIANT = { status: 'ACTIVE' } as const satisfies Prisma.ProductVariantWhereInput;

/** Ảnh thẻ sản phẩm: ảnh primary trước, rồi theo thứ tự hiển thị. */
const CARD_IMAGE_FIRST = [
  { isPrimary: 'desc' },
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
] as const satisfies Prisma.ProductImageOrderByWithRelationInput[];

interface PricedRow {
  id: string;
  minPrice: bigint;
  maxPrice: bigint;
  minRegularPrice: bigint;
  maxDiscountPercent: bigint | number;
  readyToWearMinPrice: bigint | null;
  readyToWearMaxPrice: bigint | null;
  stockGroups: string[][] | null;
}

const toNumberOrNull = (value: bigint | null) => (value === null ? null : Number(value));

@Injectable()
export class PrismaProductStorefrontRepository extends ProductStorefrontRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findCategoryVisibility(): Promise<CategoryVisibility[]> {
    return this.txHost.tx.category.findMany();
  }

  async searchPage(search: ProductSearch, at: Date, skip: number, take: number): Promise<PricedProduct[]> {
    const rows = await this.txHost.tx.$queryRaw<PricedRow[]>(productSearchSql(search, at).page(skip, take));
    return rows.map((row) => ({
      id: row.id,
      minPrice: Number(row.minPrice),
      maxPrice: Number(row.maxPrice),
      minRegularPrice: Number(row.minRegularPrice),
      maxDiscountPercent: Number(row.maxDiscountPercent),
      readyToWearMinPrice: toNumberOrNull(row.readyToWearMinPrice),
      readyToWearMaxPrice: toNumberOrNull(row.readyToWearMaxPrice),
      stockGroups: row.stockGroups ?? [],
    }));
  }

  async searchCount(search: ProductSearch, at: Date): Promise<number> {
    return (await this.txHost.tx.$queryRaw<{ total: number }[]>(productSearchSql(search, at).count))[0].total;
  }

  findWithCardImage(ids: string[]): Promise<Array<Product & { images: ProductImage[] }>> {
    return this.txHost.tx.product.findMany({
      where: { id: { in: ids } },
      include: { images: { orderBy: CARD_IMAGE_FIRST, take: 1 } },
    });
  }

  findVisibleWithDetails(where: { id: string } | { slug: string }): Promise<ProductWithDetails | null> {
    return this.txHost.tx.product.findFirst({
      where: { ...where, ...VISIBLE_PRODUCT },
      include: {
        variants: { where: VISIBLE_VARIANT, include: VARIANT_INCLUDE, orderBy: [...VARIANT_ORDER] },
        images: { orderBy: [...IMAGE_ORDER] },
      },
    });
  }

  findVisibleFabrics(productId: string): Promise<Fabric[]> {
    return this.txHost.tx.fabric.findMany({
      where: { isHidden: false, products: { some: { productId } } },
      select: {
        id: true,
        code: true,
        name: true,
        composition: true,
        superGrade: true,
        weightGramsPerMeter: true,
        pattern: true,
        season: true,
        source: true,
        imageStorageKey: true,
        isHidden: true,
        color: { select: { id: true, code: true, name: true, hex: true } },
      },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
    });
  }

  async findSuitComponents(suitId: string): Promise<StorefrontSuitComponent[]> {
    const rows = await this.txHost.tx.suitComponent.findMany({
      where: { suitId, component: { ...VISIBLE_PRODUCT, readyToWearEnabled: true } },
      select: {
        garmentType: true,
        component: { include: { variants: { where: VISIBLE_VARIANT, include: VARIANT_INCLUDE, orderBy: [...VARIANT_ORDER] } } },
      },
    });
    return sortSuitLinks(rows.map(({ garmentType, component }) => ({ garmentType: garmentType as SuitComponentType, product: component })));
  }

  async isVisible(productId: string): Promise<boolean> {
    const product = await this.txHost.tx.product.findFirst({
      where: { id: productId, ...VISIBLE_PRODUCT },
      select: { id: true },
    });
    return product !== null;
  }

  findVisibleVariants(productId: string, skip: number, take: number): Promise<VariantWithOptions[]> {
    return this.txHost.tx.productVariant.findMany({
      where: { productId, ...VISIBLE_VARIANT },
      include: VARIANT_INCLUDE,
      orderBy: [...NEWEST_FIRST],
      skip,
      take,
    });
  }

  countVisibleVariants(productId: string): Promise<number> {
    return this.txHost.tx.productVariant.count({ where: { productId, ...VISIBLE_VARIANT } });
  }

  findVisibleVariant(productId: string, variantId: string): Promise<VariantWithOptions | null> {
    return this.txHost.tx.productVariant.findFirst({
      where: { id: variantId, productId, ...VISIBLE_VARIANT, product: VISIBLE_PRODUCT },
      include: VARIANT_INCLUDE,
    });
  }
}
