import { Injectable } from '@nestjs/common';
import { paginate, type Paginated } from '#src/common/pagination/paginate.js';
import { auditSnapshot } from '#src/common/utils/audit-changes.util.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { FulfillmentService, type GhnWardChoice, type WardWithMapping } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { GHN_WARD_UNMAPPED } from '#src/modules/checkout/models/order-flag.model.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';

export interface WardMappingRow extends WardWithMapping {
  /** Đơn có Cờ `shipment_creation_failed` chưa gỡ do phường chưa ánh xạ. */
  flaggedOrderCount: number;
}

const AUDITED = ['ghnProvinceId', 'ghnProvinceName', 'ghnWardId', 'ghnWardName', 'verifiedById'] as const;

/**
 * Admin ánh xạ phường/xã sang GHN (US-1004). `fulfillment` giữ ánh xạ, `checkout` giữ Cờ, và `fulfillment` không gọi
 * `checkout`, nên hai phần ghép ở đây.
 */
@Injectable()
export class GhnWardMappingsService {
  constructor(
    private readonly fulfillment: FulfillmentService,
    private readonly flags: OrderFlagRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly auditLog: AuditLog,
  ) {}

  /** Phường nhiều đơn bị ảnh hưởng nhất trước. Danh mục cố định khoảng 3.300 phường nên xếp trong bộ nhớ. */
  async list({ unmappedOnly, page, limit }: { unmappedOnly: boolean; page: number; limit: number }): Promise<Paginated<WardMappingRow>> {
    const [wards, counts] = await Promise.all([this.fulfillment.listWardMappings(unmappedOnly), this.flags.countOpenByWard(GHN_WARD_UNMAPPED)]);
    const rows = wards
      .map((ward) => ({ ...ward, flaggedOrderCount: counts.get(ward.wardCode) ?? 0 }))
      .sort((left, right) => right.flaggedOrderCount - left.flaggedOrderCount || left.wardCode.localeCompare(right.wardCode));
    return paginate(
      page,
      limit,
      async ({ skip, take }) => rows.slice(skip, skip + take),
      async () => rows.length,
    );
  }

  /** Đơn có Cờ không tự chạy tiếp: Quản lý shop bàn giao lại rồi gỡ Cờ (US-1004 AC2). */
  async confirm(wardCode: string, choice: GhnWardChoice, adminId: string): Promise<WardMappingRow> {
    const target = await this.fulfillment.findGhnWardTarget(wardCode, choice);
    await this.transactionRunner.run(async () => {
      const previous = await this.fulfillment.confirmWardMapping(wardCode, target, adminId);
      await this.auditLog.record({
        actorUserId: adminId,
        action: 'ghn-ward-mapping.confirm',
        entityType: 'ghn-ward-mapping',
        entityId: wardCode,
        ...(previous ? { before: auditSnapshot(previous, AUDITED) } : {}),
        after: auditSnapshot({ ...target, verifiedById: adminId }, AUDITED),
      });
    });
    const [ward, counts] = await Promise.all([this.fulfillment.getWardMapping(wardCode), this.flags.countOpenByWard(GHN_WARD_UNMAPPED)]);
    return { ...ward, flaggedOrderCount: counts.get(wardCode) ?? 0 };
  }
}
