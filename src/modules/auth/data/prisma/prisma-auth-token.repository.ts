import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import type { RefreshClaim, RefreshSession } from '#src/modules/auth/models/auth-token.model.js';

@Injectable()
export class PrismaAuthTokenRepository extends AuthTokenRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.txHost.tx.refreshToken.create({ data: { userId, tokenHash, expiresAt } });
  }

  findRefreshSession(tokenHash: string): Promise<RefreshSession | null> {
    return this.txHost.tx.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });
  }

  async claimRefreshToken(id: string): Promise<RefreshClaim> {
    const now = new Date();
    const claimed = await this.txHost.tx.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: now, rotatedAt: now },
    });
    if (claimed.count > 0) return 'claimed';
    const token = await this.txHost.tx.refreshToken.findUnique({ where: { id }, select: { rotatedAt: true } });
    return token?.rotatedAt ? 'rotated' : 'revoked';
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.txHost.tx.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeRefreshTokensOf(userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.txHost.tx.refreshToken.updateMany({
      where: { userId: { in: userIds }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
