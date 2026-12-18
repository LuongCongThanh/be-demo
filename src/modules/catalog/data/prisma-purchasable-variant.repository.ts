import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { PurchasableVariantRepository } from '#src/modules/catalog/services/contracts/purchasable-variant.repository.js';
import type { PurchasableVariant, VariantSummary } from '#src/modules/catalog/models/purchasable-variant.model.js';

@Injectable()
export class PrismaPurchasableVariantRepository extends PurchasableVariantRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async findPurchasable(variantIds: string[], at: Date, { lockForUpdate }: { lockForUpdate: boolean }): Promise<PurchasableVariant[]> {
    const { tx } = this.txHost;
    if (lockForUpdate) {
      if (!this.txHost.isTransactionActive()) {
        throw new Error('lockForUpdate requires an active transaction: call it inside TransactionRunner.run()');
      }
      await tx.$queryRaw`
        SELECT id FROM product_variants
        WHERE id IN (${Prisma.join(variantIds.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY id FOR UPDATE
      `;
    }
    const [variants, sales] = await Promise.all([
      tx.productVariant.findMany({
        // Chỉ mua được khi Sản phẩm bật Hàng có sẵn (BR-CAT-01/02) và có cân nặng để tính phí ship (BR-CAT-06).
        where: {
          id: { in: variantIds },
          status: 'ACTIVE',
          product: { status: 'ACTIVE', readyToWearEnabled: true, weightGrams: { not: null } },
        },
        include: {
          product: { select: { name: true, weightGrams: true } },
          size: { select: { name: true } },
          color: { select: { name: true } },
        },
      }),
      tx.salePrice.findMany({
        where: { variantId: { in: variantIds }, startsAt: { lte: at }, endsAt: { gt: at } },
        select: { variantId: true, price: true },
      }),
    ]);
    const saleByVariant = new Map(sales.map((sale) => [sale.variantId, sale.price]));
    return variants.flatMap((variant) => {
      const { weightGrams } = variant.product;
      if (weightGrams === null) return [];
      return [
        {
          id: variant.id,
          sku: variant.sku,
          productName: variant.product.name,
          sizeName: variant.size.name,
          colorName: variant.color.name,
          weightGrams,
          price: variant.price,
          salePrice: saleByVariant.get(variant.id) ?? null,
        },
      ];
    });
  }

  async findSummaries(variantIds: string[], at: Date): Promise<VariantSummary[]> {
    const { tx } = this.txHost;
    const [variants, sales] = await Promise.all([
      tx.productVariant.findMany({
        where: { id: { in: variantIds } },
        select: { id: true, sku: true, status: true, price: true, product: { select: { name: true } } },
      }),
      tx.salePrice.findMany({
        where: { variantId: { in: variantIds }, startsAt: { lte: at }, endsAt: { gt: at } },
        select: { variantId: true, price: true },
      }),
    ]);
    const saleByVariant = new Map(sales.map((sale) => [sale.variantId, sale.price]));
    return variants.map(({ product, ...variant }) => ({
      ...variant,
      productName: product.name,
      salePrice: saleByVariant.get(variant.id) ?? null,
    }));
  }
}
