import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { FulfillmentService, WardWithMapping } from '#src/modules/fulfillment/services/fulfillment.service.js';
import { GhnWardMappingsService } from '#src/modules/checkout/services/ghn-ward-mappings.service.js';
import type { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';

const TARGET = { ghnProvinceId: 10, ghnProvinceName: 'Hồ Chí Minh', ghnWardId: 101, ghnWardName: 'Phường A' };
const ward = (wardCode: string, mapping: WardWithMapping['mapping'] = null): WardWithMapping => ({
  wardCode,
  wardName: `Phường ${wardCode}`,
  provinceCode: '79',
  provinceName: 'Thành phố Hồ Chí Minh',
  mapping,
});

class TrackingRunner extends TransactionRunner {
  open = false;
  async run<T>(work: () => Promise<T>): Promise<T> {
    this.open = true;
    try {
      return await work();
    } finally {
      this.open = false;
    }
  }
}

function setup() {
  const runner = new TrackingRunner();
  const calls: string[] = [];
  const audits: AuditEntry[] = [];
  const at = (name: string) => calls.push(`${name}:${runner.open ? 'tx' : 'no-tx'}`);
  const fulfillment = {
    wards: [ward('00001'), ward('00002'), ward('00003', { ...TARGET, verifiedById: null }), ward('00004')],
    previous: null as unknown,
    targetError: null as Error | null,
    async listWardMappings(unmappedOnly: boolean) {
      return this.wards.filter(({ mapping }) => !unmappedOnly || mapping === null);
    },
    async findGhnWardTarget() {
      at('ghn');
      if (this.targetError) throw this.targetError;
      return TARGET;
    },
    async confirmWardMapping(wardCode: string, target: typeof TARGET, adminId: string) {
      at('save');
      this.wards = this.wards.map((row) => (row.wardCode === wardCode ? { ...row, mapping: { ...target, verifiedById: adminId } } : row));
      return this.previous;
    },
    async getWardMapping(wardCode: string) {
      return this.wards.find((row) => row.wardCode === wardCode)!;
    },
  };
  const flags = {
    countOpenByWard: async (reason: string) =>
      reason === 'ghn_ward_unmapped'
        ? new Map([
            ['00004', 3],
            ['00002', 1],
          ])
        : new Map(),
  };
  const audit = {
    record: async (entry: AuditEntry) => {
      at('audit');
      audits.push(entry);
    },
  };
  const service = new GhnWardMappingsService(fulfillment as unknown as FulfillmentService, flags as unknown as OrderFlagRepository, runner, audit);
  return { service, fulfillment, calls, audits };
}

describe('GhnWardMappingsService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('US-1004: unmapped wards with the most flagged orders come first, then by ward code', async () => {
    const page = await ctx.service.list({ unmappedOnly: true, page: 1, limit: 20 });

    expect(page.data.map(({ wardCode, flaggedOrderCount }) => [wardCode, flaggedOrderCount])).toEqual([
      ['00004', 3],
      ['00002', 1],
      ['00001', 0],
    ]);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
  });

  it('US-1004: pages over every ward when mapped wards are included', async () => {
    const page = await ctx.service.list({ unmappedOnly: false, page: 2, limit: 3 });

    expect(page.data.map(({ wardCode }) => wardCode)).toEqual(['00003']);
    expect(page.meta).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });
  });

  it('US-1004: asks GHN outside the transaction, then saves and audits in one', async () => {
    const saved = await ctx.service.confirm('00004', { ghnProvinceId: 10, ghnWardId: 101 }, 'admin-1');

    expect(saved).toEqual({ ...ward('00004', { ...TARGET, verifiedById: 'admin-1' }), flaggedOrderCount: 3 });
    expect(ctx.calls).toEqual(['ghn:no-tx', 'save:tx', 'audit:tx']);
    expect(ctx.audits).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'ghn-ward-mapping.confirm',
        entityType: 'ghn-ward-mapping',
        entityId: '00004',
        after: { ...TARGET, verifiedById: 'admin-1' },
      },
    ]);
  });

  it('US-1004: the audit entry keeps what the new mapping replaced', async () => {
    ctx.fulfillment.previous = { wardCode: '00004', ...TARGET, ghnWardId: 7, ghnWardName: 'Phường Cũ', verifiedById: null };

    await ctx.service.confirm('00004', { ghnProvinceId: 10, ghnWardId: 101 }, 'admin-1');

    expect(ctx.audits[0]).toMatchObject({
      before: { ghnWardId: 7, ghnWardName: 'Phường Cũ', verifiedById: null },
      after: { ghnWardId: 101, ghnWardName: 'Phường A', verifiedById: 'admin-1' },
    });
  });

  it('US-1004: an invalid GHN ward saves and audits nothing', async () => {
    ctx.fulfillment.targetError = new InvalidInputError('x', { code: 'invalid_ghn_ward' });

    await expect(ctx.service.confirm('00004', { ghnProvinceId: 1, ghnWardId: 1 }, 'admin-1')).rejects.toBeInstanceOf(InvalidInputError);
    expect(ctx.calls).toEqual(['ghn:no-tx']);
  });
});
