import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation } from '#src/infrastructure/database/prisma-error.util.js';
import { FabricRepository } from '#src/modules/catalog/fabric/services/contracts/fabric.repository.js';
import type { Fabric, FabricChanges, FabricFilter, NewFabric } from '#src/modules/catalog/fabric/models/fabric.model.js';

const FABRIC_FIELDS = {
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
} as const;

const ORDER = [{ name: 'asc' }, { code: 'asc' }] as const;

@Injectable()
export class PrismaFabricRepository extends FabricRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  list(): Promise<Fabric[]> {
    return this.txHost.tx.fabric.findMany({ select: FABRIC_FIELDS, orderBy: [...ORDER] });
  }

  listVisible({ season, pattern, colorCode }: FabricFilter): Promise<Fabric[]> {
    return this.txHost.tx.fabric.findMany({
      where: { isHidden: false, season, pattern, ...(colorCode !== undefined && { color: { code: colorCode } }) },
      select: FABRIC_FIELDS,
      orderBy: [...ORDER],
    });
  }

  find(id: string): Promise<Fabric | null> {
    return this.txHost.tx.fabric.findUnique({ where: { id }, select: FABRIC_FIELDS });
  }

  async create(input: NewFabric): Promise<Fabric> {
    try {
      return await this.txHost.tx.fabric.create({ data: input, select: FABRIC_FIELDS });
    } catch (error) {
      if (isUniqueViolation(error, 'code')) throw new ConflictError(`Fabric code "${input.code}" already exists`);
      throw error;
    }
  }

  update(id: string, changes: FabricChanges): Promise<Fabric> {
    return this.txHost.tx.fabric.update({ where: { id }, data: changes, select: FABRIC_FIELDS });
  }

  updateImage(id: string, storageKey: string | null): Promise<Fabric> {
    return this.txHost.tx.fabric.update({ where: { id }, data: { imageStorageKey: storageKey }, select: FABRIC_FIELDS });
  }

  async delete(id: string): Promise<void> {
    try {
      await this.txHost.tx.fabric.delete({ where: { id } });
    } catch (error) {
      // BR-CAT-24.4: Vải còn trong `product_fabrics` (FK RESTRICT) → chỉ ẩn được.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictError('A fabric used by a product cannot be deleted; hide it instead');
      }
      throw error;
    }
  }
}
