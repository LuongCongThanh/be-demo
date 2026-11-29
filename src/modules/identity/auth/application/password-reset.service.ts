import { Injectable, Logger } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';
import { sendBestEffort } from '#src/modules/identity/auth/application/send-best-effort.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import { GENERIC_FORGOT_PASSWORD_MESSAGE } from '#src/modules/identity/auth/domain/auth-rules.js';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly tokens: AuthTokenRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly mailSender: MailSender,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async forgotPassword(input: { email: string }): Promise<{ message: string }> {
    const user = await this.accounts.findByEmail(input.email);

    // Không tồn tại → vẫn trả message giống hệt case hợp lệ, KHÔNG throw 404
    // (chống enumeration, quyết định #10).
    if (!user) {
      return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
    }

    const rawToken = await this.tokenService.createPasswordResetToken(user.id);
    await sendBestEffort(
      this.logger,
      () => this.mailSender.sendPasswordResetEmail(user.email, rawToken),
      `Failed to send password reset email to ${user.email}`,
    );

    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(input: { token: string; password: string }): Promise<{ message: string }> {
    // Hash raw token nhận từ client để so khớp với DB — không bao giờ query
    // DB bằng raw token (DB chỉ lưu tokenHash).
    const tokenHash = this.tokenService.hashRawToken(input.token);

    const resetToken = await this.tokens.findPasswordReset(tokenHash);

    if (!resetToken || resetToken.usedAt !== null || resetToken.expiresAt < new Date()) {
      // Không phân biệt "không tồn tại" / "đã dùng" / "hết hạn" trong message
      // trả về client — tránh lộ thông tin thừa.
      throw new InvalidInputError('Invalid or expired token');
    }

    // Claim token TRƯỚC khi hash password mới: hash (argon2) tốn CPU, nếu
    // hash trước rồi mới claim thì request thua race phí công hash một mật
    // khẩu sẽ bị vứt bỏ. Claim trước cũng tránh giữ transaction DB mở trong
    // lúc argon2 chạy (như lý do register() hash password ngoài transaction).
    // "Claim" bằng conditional update (usedAt: null trong WHERE) để đóng race
    // window giữa find ở trên và update này.
    if (!(await this.tokens.claimPasswordReset(resetToken.id))) {
      throw new InvalidInputError('Invalid or expired token');
    }

    const newPasswordHash = await this.passwordService.hash(input.password);
    await this.applyPasswordReset(resetToken.userId, newPasswordHash);

    return { message: 'Password has been reset. Please log in again.' };
  }

  // Chỉ gọi sau khi đã thắng race claim token ở trên: update password mới +
  // revoke TOÀN BỘ refresh token của user (không chỉ 1 cái, giống logout-all
  // — xem 11-reset-password.md).
  private applyPasswordReset(userId: string, newPasswordHash: string): Promise<void> {
    return this.transactionRunner.run(async () => {
      await this.accounts.setPasswordHash(userId, newPasswordHash);
      await this.tokens.revokeRefreshTokensOf([userId]);
    });
  }
}
