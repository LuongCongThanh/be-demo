import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { sortSuitLinks, type SuitCandidate, type SuitComponentLink } from '#src/modules/catalog/product/models/suit.rules.js';
import { SuitComponentRepository } from '#src/modules/catalog/product/services/contracts/suit-component.repository.js';

@Injectable()
export class PrismaSuitComponentRepository extends SuitComponentRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async listLinks(suitId: string): Promise<SuitComponentLink[]> {
    const rows = await this.txHost.tx.suitComponent.findMany({ where: { suitId }, select: { garmentType: true, componentId: true } });
    return sortSuitLinks(rows.map((row) => ({ garmentType: row.garmentType as SuitComponentLink['garmentType'], productId: row.componentId })));
  }

  async lockCandidatesForShare(productIds: string[]): Promise<SuitCandidate[]> {
    this.requireTransaction('lockCandidatesForShare');
    if (productIds.length === 0) return [];
    const ids = [...productIds].sort();
    return this.txHost.tx.$queryRaw<SuitCandidate[]>`
      SELECT id, garment_type AS "garmentType", gender FROM products
      WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR SHARE`;
  }

  async replace(suitId: string, links: SuitComponentLink[]): Promise<void> {
    await this.txHost.tx.suitComponent.deleteMany({ where: { suitId } });
    await this.txHost.tx.suitComponent.createMany({
      data: links.map(({ garmentType, productId }) => ({ suitId, garmentType, componentId: productId })),
    });
  }

  async lockActiveReadyToWearSuitsUsing(componentId: string): Promise<string[]> {
    this.requireTransaction('lockActiveReadyToWearSuitsUsing');
    const rows = await this.txHost.tx.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM products p JOIN suit_components sc ON sc.suit_id = p.id
      WHERE sc.component_id = ${componentId}::uuid AND p.status = 'ACTIVE' AND p.ready_to_wear_enabled
      ORDER BY p.id FOR UPDATE OF p`;
    return rows.map((row) => row.id);
  }

  async isComponent(productId: string): Promise<boolean> {
    return (await this.txHost.tx.suitComponent.count({ where: { componentId: productId } })) > 0;
  }

  async hasComponents(suitId: string): Promise<boolean> {
    return (await this.txHost.tx.suitComponent.count({ where: { suitId } })) > 0;
  }

  async hasVariants(productId: string): Promise<boolean> {
    return (await this.txHost.tx.productVariant.count({ where: { productId } })) > 0;
  }

  private requireTransaction(method: string): void {
    if (!this.txHost.isTransactionActive()) throw new Error(`${method} requires an active transaction: call it inside TransactionRunner.run()`);
  }
}
