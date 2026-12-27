import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import type { AdministrativeUnit } from '#src/modules/fulfillment/models/administrative-unit.model.js';
import {
  findSameProvince,
  findSameUnit,
  isSameTarget,
  type GhnUnit,
  type GhnWardSyncReport,
  type GhnWardTarget,
} from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import { AdministrativeUnitRepository } from '#src/modules/fulfillment/services/contracts/administrative-unit.repository.js';
import { GhnClient } from '#src/modules/fulfillment/services/contracts/ghn-client.port.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';

/**
 * Khớp phường/xã đang hoạt động với danh mục 2 cấp của GHN theo tên (US-1004, fulfillment.md §10.2). Chạy lại được: dòng
 * Admin đã xác nhận giữ nguyên, dòng tự động theo GHN khi GHN đổi ID hoặc tên, không xoá dòng nào.
 */
@Injectable()
export class GhnWardSyncService {
  constructor(
    private readonly units: AdministrativeUnitRepository,
    private readonly mappings: GhnWardMappingRepository,
    private readonly ghn: GhnClient,
  ) {}

  async sync(): Promise<GhnWardSyncReport> {
    const ghnProvinces = await this.ghn.listProvinces();
    if (ghnProvinces.length === 0) throw new UnavailableError('GHN returned no province');
    const report: GhnWardSyncReport = { created: 0, updated: 0, unchanged: 0, keptVerified: 0, unmatched: [] };
    for (const province of await this.units.listActiveProvinces()) {
      await this.syncProvince(province, findSameProvince(province.name, ghnProvinces), report);
    }
    return report;
  }

  private async syncProvince(province: AdministrativeUnit, ghnProvince: GhnUnit | null, report: GhnWardSyncReport): Promise<void> {
    const wards = await this.units.listActiveWards(province.code);
    const ghnWards = ghnProvince ? await this.ghn.listWards(ghnProvince.id) : [];
    const existing = new Map((await this.mappings.findByWardCodes(wards.map(({ code }) => code))).map((row) => [row.wardCode, row]));
    const used = new Set<number>();
    const unmatched: AdministrativeUnit[] = [];
    const created: ({ wardCode: string } & GhnWardTarget)[] = [];

    for (const ward of wards) {
      const current = existing.get(ward.code);
      if (current && current.verifiedById !== null) {
        used.add(current.ghnWardId);
        report.keptVerified += 1;
        continue;
      }
      const ghnWard = findSameUnit(ward.name, ghnWards);
      if (!ghnProvince || !ghnWard) {
        unmatched.push(ward);
        continue;
      }
      used.add(ghnWard.id);
      const target = { ghnProvinceId: ghnProvince.id, ghnProvinceName: ghnProvince.name, ghnWardId: ghnWard.id, ghnWardName: ghnWard.name };
      if (!current) created.push({ wardCode: ward.code, ...target });
      else if (isSameTarget(current, target)) report.unchanged += 1;
      else if (await this.mappings.updateAutomatic(ward.code, target)) report.updated += 1;
    }

    if (created.length > 0) report.created += await this.mappings.addAutomatic(created);
    if (unmatched.length > 0) {
      report.unmatched.push({ province, ghnProvince, wards: unmatched, unusedGhnWards: ghnWards.filter(({ id }) => !used.has(id)) });
    }
  }
}
