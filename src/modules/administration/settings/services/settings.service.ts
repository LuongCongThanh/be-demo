import { Injectable } from '@nestjs/common';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { auditChanges } from '#src/common/utils/audit-changes.util.js';
import { AuditLog } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { AuditLogRecord } from '#src/modules/administration/audit/models/audit-log.model.js';
import { AuditService } from '#src/modules/administration/audit/services/audit.service.js';
import {
  SETTING_AUDIT_ENTITY,
  SETTING_DEFAULTS,
  SETTING_KEYS,
  assertSettingKey,
  assertSettingValue,
  type OperationalSettings,
  type Setting,
  type SettingChange,
  type SettingKey,
} from '#src/modules/administration/settings/models/setting-keys.js';
import { SettingsRepository, type StoredSetting } from '#src/modules/administration/settings/services/contracts/settings.repository.js';

/**
 * Cấu hình vận hành (US-1002, Ticket 89). Sửa một key: một giao dịch khoá dòng, ghi giá trị và một dòng `audit_logs`
 * (`entity_id` = key). Checkout đọc mỗi lần Tính thử, không cache (Q6), nên giá trị mới áp cho Tính thử tạo sau đó.
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly audits: AuditService,
    private readonly transactionRunner: TransactionRunner,
    private readonly audit: AuditLog,
  ) {}

  async list(): Promise<Setting[]> {
    const stored = new Map((await this.settings.findAll()).map((row) => [row.key, row]));
    return SETTING_KEYS.map((key) => toSetting(key, stored.get(key)));
  }

  async getOperationalSettings(): Promise<OperationalSettings> {
    const values = new Map((await this.list()).map(({ key, value }) => [key, value]));
    const valueOf = (key: SettingKey) => values.get(key) ?? SETTING_DEFAULTS[key];
    return {
      shippingFallbackFee: valueOf('shipping.fallback_fee'),
      freeShippingThreshold: valueOf('shipping.free_threshold'),
      codMaxOrderTotal: valueOf('cod.max_order_total'),
    };
  }

  async update(key: string, value: unknown, actorUserId: string): Promise<Setting> {
    const settingKey = assertSettingKey(key);
    const next = assertSettingValue(value);
    return this.transactionRunner.run(async () => {
      const current = await this.settings.lockOrCreate(settingKey, SETTING_DEFAULTS[settingKey]);
      const saved = await this.settings.update(settingKey, next, actorUserId);
      const changes = auditChanges({ value: storedValue(settingKey, current) }, { value: next }, ['value']);
      await this.audit.record({ actorUserId, action: 'setting.update', entityType: SETTING_AUDIT_ENTITY, entityId: settingKey, ...changes });
      return toSetting(settingKey, saved);
    });
  }

  /** Lịch sử sửa cấu hình: dòng `audit_logs` của `entity_type = setting`, mới nhất trước (Q4). */
  async history(page: number, limit: number): Promise<Paginated<SettingChange>> {
    const result = await this.audits.list({ page, limit, entityType: SETTING_AUDIT_ENTITY });
    return { ...result, data: result.data.map(toChange) };
  }
}

function toSetting(key: SettingKey, row: StoredSetting | undefined): Setting {
  if (!row) return { key, value: SETTING_DEFAULTS[key], updatedAt: null, updatedBy: null };
  return { key, value: storedValue(key, row), updatedAt: row.updatedAt, updatedBy: row.updatedBy };
}

/** Chỉ service ghi `settings` và luôn ghi số đã kiểm; dòng sai kiểu (sửa tay ở DB) dùng giá trị mặc định. */
function storedValue(key: SettingKey, row: StoredSetting): number {
  const { value } = row;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : SETTING_DEFAULTS[key];
}

function valueField(side: unknown): number | null {
  const value = (side as { value?: unknown } | null)?.value;
  return typeof value === 'number' ? value : null;
}

function toChange(row: AuditLogRecord): SettingChange {
  return { key: row.entityId, before: valueField(row.before), after: valueField(row.after), actorUserId: row.actorUserId, changedAt: row.createdAt };
}
