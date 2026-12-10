import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import type { EmailTokenRecord, EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

const RECORD_SELECT = { id: true, userId: true, type: true, expiresAt: true, usedAt: true, revokedAt: true } as const;

@Injectable()
export class PrismaEmailTokenRepository extends EmailTokenRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async replace(userId: string, type: EmailTokenType, tokenHash: string, expiresAt: Date): Promise<void> {
    const { authEmailToken } = this.txHost.tx;
    await authEmailToken.updateMany({ where: { userId, type, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await authEmailToken.create({ data: { userId, type, tokenHash, expiresAt } });
  }

  async revokeUsable(userId: string, type: EmailTokenType): Promise<void> {
    await this.txHost.tx.authEmailToken.updateMany({ where: { userId, type, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeAllUsable(userId: string): Promise<void> {
    await this.txHost.tx.authEmailToken.updateMany({ where: { userId, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  findLatestOfType(userIds: string[], type: EmailTokenType): Promise<EmailTokenRecord[]> {
    if (userIds.length === 0) return Promise.resolve([]);
    // `distinct` giữ dòng đầu theo `orderBy` của mỗi Tài khoản, tức token mới nhất; danh sách chỉ gồm một trang Staff.
    return this.txHost.tx.authEmailToken.findMany({
      where: { userId: { in: userIds }, type },
      distinct: ['userId'],
      orderBy: [{ userId: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: RECORD_SELECT,
    });
  }

  findByHash(tokenHash: string): Promise<EmailTokenRecord | null> {
    return this.txHost.tx.authEmailToken.findUnique({ where: { tokenHash }, select: RECORD_SELECT });
  }

  async consume(token: Pick<EmailTokenRecord, 'id' | 'userId' | 'type'>): Promise<boolean> {
    const { authEmailToken } = this.txHost.tx;
    const now = new Date();
    const used = await authEmailToken.updateMany({ where: { id: token.id, usedAt: null, revokedAt: null }, data: { usedAt: now } });
    if (used.count === 0) return false;
    await authEmailToken.updateMany({
      where: { userId: token.userId, type: token.type, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    return true;
  }
}
