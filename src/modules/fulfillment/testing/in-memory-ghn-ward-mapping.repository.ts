import type { GhnWardMapping, GhnWardTarget, WardWithMapping } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';
import { GhnWardMappingRepository } from '#src/modules/fulfillment/services/contracts/ghn-ward-mapping.repository.js';

/** Fake của Persistence Port: cùng khoá `ward_code` và cùng điều kiện `verified_by` như adapter Prisma. */
export class InMemoryGhnWardMappingRepository extends GhnWardMappingRepository {
  readonly rows = new Map<string, GhnWardMapping>();
  /** Phường/xã đang hoạt động; `mapping` lấy từ `rows`. */
  readonly wards: Omit<WardWithMapping, 'mapping'>[] = [];

  listActiveWards(unmappedOnly: boolean): Promise<WardWithMapping[]> {
    return Promise.resolve(this.wards.map((ward) => this.withMapping(ward)).filter(({ mapping }) => !unmappedOnly || mapping === null));
  }

  findWard(wardCode: string): Promise<WardWithMapping | null> {
    const ward = this.wards.find((candidate) => candidate.wardCode === wardCode);
    return Promise.resolve(ward ? this.withMapping(ward) : null);
  }

  saveConfirmed(wardCode: string, target: GhnWardTarget, adminId: string): Promise<void> {
    this.rows.set(wardCode, { wardCode, ...target, verifiedById: adminId });
    return Promise.resolve();
  }

  private withMapping(ward: Omit<WardWithMapping, 'mapping'>): WardWithMapping {
    const row = this.rows.get(ward.wardCode);
    if (!row) return { ...ward, mapping: null };
    const { wardCode: _wardCode, ...mapping } = row;
    return { ...ward, mapping };
  }

  findByWardCodes(wardCodes: string[]): Promise<GhnWardMapping[]> {
    return Promise.resolve(wardCodes.flatMap((code) => this.rows.get(code) ?? []));
  }

  addAutomatic(mappings: ({ wardCode: string } & GhnWardTarget)[]): Promise<number> {
    const added = mappings.filter(({ wardCode }) => !this.rows.has(wardCode));
    for (const mapping of added) this.rows.set(mapping.wardCode, { ...mapping, verifiedById: null });
    return Promise.resolve(added.length);
  }

  updateAutomatic(wardCode: string, target: GhnWardTarget): Promise<boolean> {
    const row = this.rows.get(wardCode);
    if (!row || row.verifiedById !== null) return Promise.resolve(false);
    this.rows.set(wardCode, { ...row, ...target });
    return Promise.resolve(true);
  }
}
