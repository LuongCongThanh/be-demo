import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { Paginated } from '#src/common/pagination/paginate.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { variantDirectorySql } from '#src/modules/catalog/data/variant-directory.query.js';
import { VariantCardRepository } from '#src/modules/catalog/services/contracts/variant-card.repository.js';
import type { VariantCard, VariantCardSearch } from '#src/modules/catalog/models/variant-card.model.js';

const OPTION = { select: { id: true, code: true, name: true } } as const;

@Injectable()
export class PrismaVariantCardRepository extends VariantCardRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async search({ q, variantIds, page, limit }: VariantCardSearch): Promise<Paginated<VariantCard>> {
    const meta = (total: number) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });
    if (variantIds?.length === 0) return { data: [], meta: meta(0) };
    const sql = variantDirectorySql({ q, variantIds });
    const { tx } = this.txHost;
    const [rows, [counted]] = await Promise.all([
      tx.$queryRaw<{ id: string }[]>(sql.page((page - 1) * limit, limit)),
      tx.$queryRaw<{ total: number }[]>(sql.count),
    ]);
    const cards = new Map((await this.findByIds(rows.map((row) => row.id))).map((card) => [card.variantId, card]));
    // Giữ thứ tự của SQL (sku, id); dòng bị xoá giữa hai truy vấn thì bỏ qua.
    const data = rows.flatMap((row) => cards.get(row.id) ?? []);
    return { data, meta: meta(counted?.total ?? 0) };
  }

  async findByIds(variantIds: string[]): Promise<VariantCard[]> {
    if (variantIds.length === 0) return [];
    const variants = await this.txHost.tx.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: { id: true, sku: true, status: true, productId: true, product: { select: { name: true } }, size: OPTION, color: OPTION },
    });
    return variants.map((variant) => ({
      variantId: variant.id,
      sku: variant.sku,
      productId: variant.productId,
      productName: variant.product.name,
      status: variant.status,
      size: variant.size,
      color: variant.color,
    }));
  }
}
