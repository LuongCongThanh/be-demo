import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import type { GhnWardMapping, GhnWardTarget, WardWithMapping } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';

const TARGET_FIELDS = { ghnProvinceId: true, ghnProvinceName: true, ghnWardId: true, ghnWardName: true, verifiedById: true } as const;
const WARD_FIELDS = {
  code: true,
  name: true,
  provinceCode: true,
  province: { select: { name: true } },
  ghnMapping: { select: TARGET_FIELDS },
} as const;

type WardRecord = { code: string; name: string; provinceCode: string; province: { name: string }; ghnMapping: WardWithMapping['mapping'] };

@Injectable()
export class PrismaGhnWardMappingRepository extends GhnWardMappingRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async listActiveWards(unmappedOnly: boolean): Promise<WardWithMapping[]> {
    const where = { isActive: true, ...(unmappedOnly ? { ghnMapping: { is: null } } : {}) };
    return (await this.txHost.tx.ward.findMany({ where, select: WARD_FIELDS })).map(toWardWithMapping);
  }

  async findWard(wardCode: string): Promise<WardWithMapping | null> {
    const ward = await this.txHost.tx.ward.findUnique({ where: { code: wardCode }, select: WARD_FIELDS });
    return ward && toWardWithMapping(ward);
  }

  findByWardCodes(wardCodes: string[]): Promise<GhnWardMapping[]> {
    return this.txHost.tx.ghnWardMapping.findMany({ where: { wardCode: { in: wardCodes } }, select: { wardCode: true, ...TARGET_FIELDS } });
  }

  async addAutomatic(mappings: ({ wardCode: string } & GhnWardTarget)[]): Promise<number> {
    return (await this.txHost.tx.ghnWardMapping.createMany({ data: mappings, skipDuplicates: true })).count;
  }

  async updateAutomatic(wardCode: string, target: GhnWardTarget): Promise<boolean> {
    return (await this.txHost.tx.ghnWardMapping.updateMany({ where: { wardCode, verifiedById: null }, data: target })).count > 0;
  }

  async saveConfirmed(wardCode: string, target: GhnWardTarget, adminId: string): Promise<void> {
    const data = { ...target, verifiedById: adminId };
    await this.txHost.tx.ghnWardMapping.upsert({ where: { wardCode }, create: { wardCode, ...data }, update: data });
  }
}

function toWardWithMapping({ code, name, provinceCode, province, ghnMapping }: WardRecord): WardWithMapping {
  return { wardCode: code, wardName: name, provinceCode, provinceName: province.name, mapping: ghnMapping };
}
