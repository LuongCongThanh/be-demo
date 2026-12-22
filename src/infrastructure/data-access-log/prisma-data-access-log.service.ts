import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TransactionHost } from '@nestjs-cls/transactional';
import { DataAccessLog, type DataAccessEntry } from '#src/infrastructure/data-access-log/data-access-log.port.js';
import { phoneHmac } from '#src/infrastructure/data-access-log/phone-hmac.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';

/** Ghi `data_access_logs` (11-database §4.11). Không có giao dịch đang mở thì ghi bằng client thường. */
@Injectable()
export class PrismaDataAccessLogService extends DataAccessLog {
  private readonly hmacSecret: string;

  constructor(
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    config: ConfigService,
  ) {
    super();
    this.hmacSecret = config.getOrThrow<string>('PII_HMAC_SECRET');
  }

  async record(entry: DataAccessEntry): Promise<void> {
    await this.txHost.tx.dataAccessLog.create({ data: this.toRow(entry) });
  }

  private toRow(entry: DataAccessEntry) {
    const { action, staffUserId } = entry;
    switch (entry.action) {
      case 'VIEW_CUSTOMER':
        return { action, staffUserId, subjectUserId: entry.subjectUserId };
      case 'VIEW_ORDER':
        return { action, staffUserId, orderId: entry.orderId, subjectUserId: entry.subjectUserId };
      case 'SEARCH_BY_PHONE':
        return { action, staffUserId, queryHmac: phoneHmac(entry.phone, this.hmacSecret) };
    }
  }
}
