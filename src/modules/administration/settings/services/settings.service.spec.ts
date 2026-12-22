import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { AuditService } from '#src/modules/administration/audit/services/audit.service.js';
import { SettingsRepository, type StoredSetting } from '#src/modules/administration/settings/services/contracts/settings.repository.js';
import { SettingsService } from '#src/modules/administration/settings/services/settings.service.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';
const EDITED_AT = new Date('2026-12-22T10:00:00.000Z');

/** Bảng `settings` trong bộ nhớ: `lockOrCreate` tạo dòng mặc định như adapter thật. */
class InMemorySettings extends SettingsRepository {
  readonly rows = new Map<string, StoredSetting>();

  async findAll(): Promise<StoredSetting[]> {
    return [...this.rows.values()];
  }

  async lockOrCreate(key: string, defaultValue: number): Promise<StoredSetting> {
    if (!this.rows.has(key)) this.rows.set(key, { key, value: defaultValue, updatedAt: EDITED_AT, updatedBy: null });
    return this.rows.get(key) as StoredSetting;
  }

  async update(key: string, value: number, updatedBy: string): Promise<StoredSetting> {
    const row = { key, value, updatedAt: EDITED_AT, updatedBy };
    this.rows.set(key, row);
    return row;
  }
}

describe('SettingsService (Ticket 89)', () => {
  let settings: InMemorySettings;
  let audit: InMemoryAuditLog;
  const audits = { list: vi.fn() };
  let service: SettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    settings = new InMemorySettings();
    audit = new InMemoryAuditLog();
    service = new SettingsService(settings, audits as unknown as AuditService, audit.runner, audit);
  });

  it('AC08, Q5: lists the three settings, each at its default until an Admin edits it', async () => {
    await expect(service.list()).resolves.toEqual([
      { key: 'shipping.fallback_fee', value: 30_000, updatedAt: null, updatedBy: null },
      { key: 'shipping.free_threshold', value: 500_000, updatedAt: null, updatedBy: null },
      { key: 'cod.max_order_total', value: 10_000_000, updatedAt: null, updatedBy: null },
    ]);
  });

  it('AC09: an edit saves the value and records one row with the value before and after, keyed by the setting', async () => {
    await expect(service.update('shipping.free_threshold', 800_000, ACTOR)).resolves.toEqual({
      key: 'shipping.free_threshold',
      value: 800_000,
      updatedAt: EDITED_AT,
      updatedBy: ACTOR,
    });
    await service.update('shipping.free_threshold', 750_000, ACTOR);

    expect(audit.entries).toEqual([
      {
        actorUserId: ACTOR,
        action: 'setting.update',
        entityType: 'setting',
        entityId: 'shipping.free_threshold',
        before: { value: 500_000 },
        after: { value: 800_000 },
      },
      {
        actorUserId: ACTOR,
        action: 'setting.update',
        entityType: 'setting',
        entityId: 'shipping.free_threshold',
        before: { value: 800_000 },
        after: { value: 750_000 },
      },
    ]);
  });

  it('Q12: saving the same value still records one row with empty changes', async () => {
    await service.update('cod.max_order_total', 10_000_000, ACTOR);
    expect(audit.entries).toEqual([expect.objectContaining({ entityId: 'cod.max_order_total', before: {}, after: {} })]);
  });

  it.each([0, 1, Number.MAX_SAFE_INTEGER])('AC12: %s is a valid value', async (value) => {
    await expect(service.update('shipping.fallback_fee', value, ACTOR)).resolves.toMatchObject({ value });
  });

  it.each([-1, Number.MAX_SAFE_INTEGER + 1, 1.5, '30000', null])('AC12: %s is refused 400 and nothing is saved or recorded', async (value) => {
    await expect(service.update('shipping.fallback_fee', value, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(settings.rows.size).toBe(0);
    expect(audit.entries).toEqual([]);
  });

  it.each(['hold.minutes', 'payment.link_minutes', 'company.name'])('AC12: key %s is not a setting: 400, nothing saved', async (key) => {
    await expect(service.update(key, 15, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(settings.rows.size).toBe(0);
    expect(audit.entries).toEqual([]);
  });

  it('AC11: checkout reads the stored values, the defaults for the rest', async () => {
    await service.update('cod.max_order_total', 5_000_000, ACTOR);
    await expect(service.getOperationalSettings()).resolves.toEqual({
      shippingFallbackFee: 30_000,
      freeShippingThreshold: 500_000,
      codMaxOrderTotal: 5_000_000,
    });
  });

  it('AC09: the history reads setting rows of the audit log, newest first as the log returns them', async () => {
    audits.list.mockResolvedValue({
      data: [
        {
          id: 'a2',
          actorUserId: ACTOR,
          action: 'setting.update',
          entityType: 'setting',
          entityId: 'cod.max_order_total',
          before: {},
          after: {},
          reason: null,
          requestId: 'r2',
          createdAt: EDITED_AT,
        },
        {
          id: 'a1',
          actorUserId: ACTOR,
          action: 'setting.update',
          entityType: 'setting',
          entityId: 'cod.max_order_total',
          before: { value: 10_000_000 },
          after: { value: 5_000_000 },
          reason: null,
          requestId: 'r1',
          createdAt: new Date('2026-12-21T10:00:00.000Z'),
        },
      ],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });

    const page = await service.history(1, 20);

    expect(audits.list).toHaveBeenCalledWith({ page: 1, limit: 20, entityType: 'setting' });
    expect(page).toEqual({
      data: [
        { key: 'cod.max_order_total', before: null, after: null, actorUserId: ACTOR, changedAt: EDITED_AT },
        { key: 'cod.max_order_total', before: 10_000_000, after: 5_000_000, actorUserId: ACTOR, changedAt: new Date('2026-12-21T10:00:00.000Z') },
      ],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
  });
});
