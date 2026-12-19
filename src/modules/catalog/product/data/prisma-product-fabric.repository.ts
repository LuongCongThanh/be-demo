import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { ProductFabricRepository, type FabricVisibility } from '#src/modules/catalog/product/services/contracts/product-fabric.repository.js';

@Injectable()
export class PrismaProductFabricRepository extends ProductFabricRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async listFabricIds(productId: string): Promise<string[]> {
    const rows = await this.txHost.tx.productFabric.findMany({ where: { productId }, select: { fabricId: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((row) => row.fabricId);
  }

  async lockFabricsForShare(fabricIds: string[]): Promise<FabricVisibility[]> {
    this.requireTransaction('lockFabricsForShare');
    if (fabricIds.length === 0) return [];
    return this.txHost.tx.$queryRaw<FabricVisibility[]>`
      SELECT id, is_hidden AS "isHidden" FROM fabrics WHERE id IN (${Prisma.join(fabricIds.map((id) => Prisma.sql`${id}::uuid`))}) FOR SHARE`;
  }

  async replace(productId: string, fabricIds: string[]): Promise<void> {
    await this.txHost.tx.productFabric.deleteMany({ where: { productId, fabricId: { notIn: fabricIds } } });
    await this.txHost.tx.productFabric.createMany({ data: fabricIds.map((fabricId) => ({ productId, fabricId })), skipDuplicates: true });
  }

  async lockActiveBespokeProductsListing(fabricId: string): Promise<string[]> {
    this.requireTransaction('lockActiveBespokeProductsListing');
    const rows = await this.txHost.tx.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM products p JOIN product_fabrics pf ON pf.product_id = p.id
      WHERE pf.fabric_id = ${fabricId}::uuid AND p.status = 'ACTIVE' AND p.bespoke_enabled
      ORDER BY p.id FOR UPDATE OF p`;
    return rows.map((row) => row.id);
  }

  private requireTransaction(method: string): void {
    if (!this.txHost.isTransactionActive()) throw new Error(`${method} requires an active transaction: call it inside TransactionRunner.run()`);
  }
}
