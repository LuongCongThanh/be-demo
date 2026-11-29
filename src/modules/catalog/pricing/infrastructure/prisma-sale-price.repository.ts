import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  SalePriceRepository,
  type NewSalePrice,
} from '#src/modules/catalog/pricing/application/ports/sale-price.repository.js';
import {
  OVERLAP_MESSAGE,
  type ActiveSalePrice,
  type SalePrice,
  type SaleVariant,
} from '#src/modules/catalog/pricing/domain/sale-price.model.js';
import { findActiveSalePrices } from '#src/modules/catalog/pricing/infrastructure/active-sale-prices.js';

/** Constraint name from migration `20261113180000_sale_prices` (BR-PRC-02). */
const NO_OVERLAP_CONSTRAINT = 'sale_prices_no_overlap';

@Injectable()
export class PrismaSalePriceRepository extends SalePriceRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async lockVariants(variantIds: string[]): Promise<void> {
    if (variantIds.length === 0) return;
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockVariants requires an active transaction: call it inside TransactionRunner.run()');
    }
    await this.txHost.tx
      .$queryRaw`SELECT id FROM product_variants WHERE id IN (${Prisma.join(variantIds.map((id) => Prisma.sql`${id}::uuid`))}) FOR UPDATE`;
  }

  async productExists(productId: string): Promise<boolean> {
    const product = await this.txHost.tx.product.findUnique({ where: { id: productId }, select: { id: true } });
    return product !== null;
  }

  findVariantsOfProduct(productId: string, variantIds: string[]): Promise<SaleVariant[]> {
    return this.txHost.tx.productVariant.findMany({
      where: { id: { in: variantIds }, productId },
      select: { id: true, sku: true, price: true, status: true },
    });
  }

  async findVariantPrice(variantId: string): Promise<bigint> {
    const variant = await this.txHost.tx.productVariant.findUniqueOrThrow({
      where: { id: variantId },
      select: { price: true },
    });
    return variant.price;
  }

  async findOverlappingSkus(variantIds: string[], startsAt: Date, endsAt: Date): Promise<string[]> {
    const rows = await this.txHost.tx.salePrice.findMany({
      where: { variantId: { in: variantIds }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
      select: { variant: { select: { sku: true } } },
    });
    return rows.map((row) => row.variant.sku);
  }

  findById(id: string): Promise<SalePrice | null> {
    return this.txHost.tx.salePrice.findUnique({ where: { id } });
  }

  listForProduct(productId: string): Promise<SalePrice[]> {
    return this.txHost.tx.salePrice.findMany({
      where: { variant: { productId } },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    });
  }

  create(input: NewSalePrice): Promise<SalePrice> {
    return withOverlapError(() => this.txHost.tx.salePrice.create({ data: input }));
  }

  update(id: string, data: { price?: bigint; startsAt?: Date; endsAt?: Date }): Promise<SalePrice> {
    return withOverlapError(() => this.txHost.tx.salePrice.update({ where: { id }, data }));
  }

  async delete(id: string): Promise<void> {
    await this.txHost.tx.salePrice.delete({ where: { id } });
  }

  findActive(variantIds: string[], at: Date): Promise<Map<string, ActiveSalePrice>> {
    return findActiveSalePrices(this.txHost.tx, variantIds, at);
  }

  async findBlockingPrice(variantId: string, price: bigint, at: Date): Promise<bigint | null> {
    const blocking = await this.txHost.tx.salePrice.findFirst({
      where: { variantId, endsAt: { gt: at }, price: { gte: price } },
      select: { price: true },
    });
    return blocking?.price ?? null;
  }
}

/** Postgres từ chối vì hai Giá khuyến mãi của một Biến thể giao nhau (exclusion constraint, BR-PRC-02). */
async function withOverlapError<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isSalePriceOverlap(error)) throw new ConflictError(OVERLAP_MESSAGE);
    throw error;
  }
}

function isSalePriceOverlap(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  let meta = '';
  try {
    meta = JSON.stringify(error.meta, (_key, value: unknown) => (typeof value === 'bigint' ? value.toString() : value));
  } catch {
    // meta không serialize được: chỉ dựa vào message.
  }
  return `${error.message} ${meta}`.includes(NO_OVERLAP_CONSTRAINT) || meta.includes('23P01');
}
