import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { AdministrativeUnit, Province, Ward } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';

const UNIT_FIELDS = { code: true, name: true } as const;

@Injectable()
export class PrismaAdministrativeUnitRepository extends AdministrativeUnitRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  listActiveProvinces(): Promise<AdministrativeUnit[]> {
    return this.txHost.tx.province.findMany({ where: { isActive: true }, select: UNIT_FIELDS });
  }

  listActiveWards(provinceCode: string): Promise<AdministrativeUnit[]> {
    return this.txHost.tx.ward.findMany({ where: { provinceCode, isActive: true }, select: UNIT_FIELDS });
  }

  findProvince(code: string): Promise<Province | null> {
    return this.txHost.tx.province.findUnique({ where: { code }, select: { ...UNIT_FIELDS, isActive: true } });
  }

  findWard(code: string): Promise<Ward | null> {
    return this.txHost.tx.ward.findUnique({ where: { code }, select: { ...UNIT_FIELDS, provinceCode: true, isActive: true } });
  }
}
