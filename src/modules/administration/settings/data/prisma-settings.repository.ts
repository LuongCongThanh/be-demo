import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { SettingsRepository, type StoredSetting } from '#src/modules/administration/settings/services/contracts/settings.repository.js';

const FIELDS = { key: true, value: true, updatedAt: true, updatedBy: true } as const;

@Injectable()
export class PrismaSettingsRepository extends SettingsRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  findAll(): Promise<StoredSetting[]> {
    return this.txHost.tx.setting.findMany({ select: FIELDS, orderBy: { key: 'asc' } });
  }

  async lockOrCreate(key: string, defaultValue: number): Promise<StoredSetting> {
    if (!this.txHost.isTransactionActive()) {
      throw new Error('lockOrCreate requires an active transaction: call it inside TransactionRunner.run()');
    }
    const { tx } = this.txHost;
    // Dòng chưa có: tạo với giá trị mặc định (lần ghi đồng thời cùng key chờ ở đây), rồi khoá để đọc đúng `before`.
    await tx.$executeRaw`INSERT INTO settings (key, value, updated_at) VALUES (${key}, ${JSON.stringify(defaultValue)}::jsonb, now())
      ON CONFLICT (key) DO NOTHING`;
    await tx.$queryRaw`SELECT key FROM settings WHERE key = ${key} FOR UPDATE`;
    return tx.setting.findUniqueOrThrow({ where: { key }, select: FIELDS });
  }

  update(key: string, value: number, updatedBy: string): Promise<StoredSetting> {
    return this.txHost.tx.setting.update({ where: { key }, data: { value, updatedBy }, select: FIELDS });
  }
}
