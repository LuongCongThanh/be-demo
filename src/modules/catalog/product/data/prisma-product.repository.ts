import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { getUniqueConstraintTarget, isUniqueViolation } from '#src/infrastructure/database/prisma-error.util.js';
import { NEWEST_FIRST } from '#src/common/pagination/paginate.js';
import {
  ProductRepository,
  type AdminProductFilter,
  type NewProduct,
  type NewVariant,
  type AdminProductWithDetails,
  type ProductChanges,
  type PublishCounts,
  type PublishCountsInput,
  type VariantChanges,
} from '#src/modules/catalog/product/services/contracts/product.repository.js';
import type { Product, ProductVariant, VariantWithOptions } from '#src/modules/catalog/product/models/product.model.js';
import type { SuitComponentState } from '#src/modules/catalog/product/models/product-offering.rules.js';
import { sortSuitLinks, type SuitComponentType } from '#src/modules/catalog/product/models/suit.rules.js';
import { IMAGE_ORDER, VARIANT_INCLUDE, VARIANT_ORDER } from '#src/modules/catalog/product/data/product-prisma.js';

@Injectable()
export class PrismaProductRepository extends ProductRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findIdBySlug(slug: string): Promise<string | null> {
    const product = await this.txHost.tx.product.findUnique({ where: { slug }, select: { id: true } });
    return product?.id ?? null;
  }

  create(input: NewProduct): Promise<Product> {
    return uniqueSlug(() => this.txHost.tx.product.create({ data: input }), input.name);
  }

  findPage(filter: AdminProductFilter, skip: number, take: number): Promise<Product[]> {
    return this.txHost.tx.product.findMany({ where: adminWhere(filter), orderBy: [...NEWEST_FIRST], skip, take });
  }

  count(filter: AdminProductFilter): Promise<number> {
    return this.txHost.tx.product.count({ where: adminWhere(filter) });
  }

  findById(id: string): Promise<Product | null> {
    return this.txHost.tx.product.findUnique({ where: { id } });
  }

  async findWithDetails(id: string): Promise<AdminProductWithDetails | null> {
    const found = await this.txHost.tx.product.findUnique({
      where: { id },
      include: {
        variants: { include: VARIANT_INCLUDE, orderBy: [...VARIANT_ORDER] },
        images: { orderBy: [...IMAGE_ORDER] },
        fabrics: { select: { fabricId: true }, orderBy: { createdAt: 'asc' } },
        suitComponents: { select: { garmentType: true, componentId: true } },
      },
    });
    if (!found) return null;
    const { fabrics, suitComponents, ...product } = found;
    return {
      ...product,
      fabricIds: fabrics.map((row) => row.fabricId),
      suitComponents: sortSuitLinks(suitComponents.map((row) => ({ garmentType: row.garmentType as SuitComponentType, productId: row.componentId }))),
    };
  }

  update(id: string, changes: ProductChanges): Promise<Product> {
    return uniqueSlug(() => this.txHost.tx.product.update({ where: { id }, data: changes }), changes.name);
  }

  async findVariantIdBySku(sku: string): Promise<string | null> {
    const variant = await this.txHost.tx.productVariant.findUnique({ where: { sku }, select: { id: true } });
    return variant?.id ?? null;
  }

  async findVariantIdByOptions(productId: string, sizeId: string, colorId: string): Promise<string | null> {
    const variant = await this.txHost.tx.productVariant.findUnique({
      where: { productId_sizeId_colorId: { productId, sizeId, colorId } },
      select: { id: true },
    });
    return variant?.id ?? null;
  }

  async createVariant(input: NewVariant): Promise<VariantWithOptions> {
    try {
      return await this.txHost.tx.productVariant.create({ data: input, include: VARIANT_INCLUDE });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const target = getUniqueConstraintTarget(err) ?? [];
        throw new ConflictError(
          target.includes('sku') ? `SKU "${input.sku}" already exists` : 'This product already has a variant with this size and color',
        );
      }
      throw err;
    }
  }

  findVariant(productId: string, variantId: string): Promise<ProductVariant | null> {
    return this.txHost.tx.productVariant.findFirst({ where: { id: variantId, productId } });
  }

  findVariantWithOptions(variantId: string): Promise<VariantWithOptions> {
    return this.txHost.tx.productVariant.findUniqueOrThrow({ where: { id: variantId }, include: VARIANT_INCLUDE });
  }

  updateVariant(variantId: string, changes: VariantChanges): Promise<VariantWithOptions> {
    return this.txHost.tx.productVariant.update({ where: { id: variantId }, data: changes, include: VARIANT_INCLUDE });
  }

  async lockVariant(variantId: string): Promise<void> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockVariant requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`SELECT id FROM product_variants WHERE id = ${variantId}::uuid FOR UPDATE`;
  }

  async lockProduct(productId: string): Promise<void> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockProduct requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx.$queryRaw`SELECT id FROM products WHERE id = ${productId}::uuid FOR UPDATE`;
  }

  async publishCounts({ id: productId, readyToWearEnabled, bespokeEnabled, garmentType }: PublishCountsInput): Promise<PublishCounts> {
    const isSuit = garmentType === 'SUIT';
    if (bespokeEnabled) {
      // Khoá chia sẻ mọi Vải của Sản phẩm trước khi đếm: lệnh ẩn Vải đang chạy phải commit trước, lệnh ẩn tới sau phải chờ (BR-CAT-20.5).
      await this.txHost.tx
        .$queryRaw`SELECT f.id FROM fabrics f JOIN product_fabrics pf ON pf.fabric_id = f.id WHERE pf.product_id = ${productId}::uuid FOR SHARE OF f`;
    }
    const [activeVariants, visibleFabrics, suitComponents] = await Promise.all([
      readyToWearEnabled && !isSuit ? this.txHost.tx.productVariant.count({ where: { productId, status: 'ACTIVE' } }) : 0,
      bespokeEnabled ? this.txHost.tx.productFabric.count({ where: { productId, fabric: { isHidden: false } } }) : 0,
      readyToWearEnabled && isSuit ? this.suitComponentStates(productId) : [],
    ]);
    return { activeVariants, visibleFabrics, suitComponents };
  }

  /** Món của Bộ vest, đọc sau khi đã khoá Bộ vest: món khoá trước Bộ vest nên lần đọc này thấy bản đã commit (BR-CAT-20.5). */
  private async suitComponentStates(suitId: string): Promise<SuitComponentState[]> {
    const rows = await this.txHost.tx.suitComponent.findMany({
      where: { suitId },
      select: {
        component: {
          select: {
            status: true,
            readyToWearEnabled: true,
            weightGrams: true,
            garmentType: true,
            fit: true,
            _count: { select: { variants: { where: { status: 'ACTIVE' } } } },
          },
        },
      },
    });
    return rows.map(({ component: { _count, ...component } }) => ({ ...component, activeVariants: _count.variants }));
  }

  async countImages(productId: string, excludeImageId?: string): Promise<number> {
    // "3 ảnh khác nhau" (BR-CAT-29.1): cùng một file gắn nhiều lần chỉ tính một.
    const keys = await this.txHost.tx.productImage.findMany({
      where: { productId, ...(excludeImageId && { id: { not: excludeImageId } }) },
      select: { storageKey: true },
      distinct: ['storageKey'],
    });
    return keys.length;
  }
}

function adminWhere({ categoryId, status, q }: AdminProductFilter): Prisma.ProductWhereInput {
  return {
    ...(categoryId && { categoryId }),
    ...(status && { status }),
    ...(q && {
      OR: [{ name: { contains: q, mode: 'insensitive' } }, { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } }],
    }),
  };
}

/** Pre-check ở service chỉ cho message rõ ràng; unique constraint `slug` là chốt chặn thật khi chạy đồng thời. */
async function uniqueSlug<T>(write: () => Promise<T>, name: string | undefined): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, 'slug')) throw new ConflictError(`Product name "${name}" already exists`);
    throw error;
  }
}
