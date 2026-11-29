import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';
import type {
  EmailVerificationRecord,
  PasswordResetRecord,
  RefreshSession,
} from '#src/modules/identity/auth/domain/auth-token.model.js';

@Injectable()
export class PrismaAuthTokenRepository extends AuthTokenRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async replaceEmailVerification(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const { emailVerificationToken } = this.txHost.tx;
    await emailVerificationToken.deleteMany({ where: { userId, verifiedAt: null } });
    await emailVerificationToken.create({ data: { userId, tokenHash, expiresAt } });
  }

  findLatestEmailVerification(userId: string): Promise<EmailVerificationRecord | null> {
    return this.txHost.tx.emailVerificationToken.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
  }

  async incrementEmailVerificationAttempts(id: string, maxAttempts: number): Promise<void> {
    await this.txHost.tx.emailVerificationToken.updateMany({
      where: { id, attempts: { lt: maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
  }

  async claimEmailVerification(id: string): Promise<boolean> {
    const claimed = await this.txHost.tx.emailVerificationToken.updateMany({
      where: { id, verifiedAt: null },
      data: { verifiedAt: new Date() },
    });
    return claimed.count > 0;
  }

  async replacePasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const { passwordResetToken } = this.txHost.tx;
    await passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
    await passwordResetToken.create({ data: { userId, tokenHash, expiresAt } });
  }

  findPasswordReset(tokenHash: string): Promise<PasswordResetRecord | null> {
    return this.txHost.tx.passwordResetToken.findUnique({ where: { tokenHash } });
  }

  async claimPasswordReset(id: string): Promise<boolean> {
    const claimed = await this.txHost.tx.passwordResetToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return claimed.count > 0;
  }

  async createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.txHost.tx.refreshToken.create({ data: { userId, tokenHash, expiresAt } });
  }

  findRefreshSession(tokenHash: string): Promise<RefreshSession | null> {
    return this.txHost.tx.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });
  }

  async claimRefreshToken(id: string): Promise<boolean> {
    const claimed = await this.txHost.tx.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return claimed.count > 0;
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
