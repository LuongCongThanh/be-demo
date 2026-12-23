import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import type { AccountType } from '#src/modules/auth/models/account.model.js';
import { accountAcceptsToken, EMAIL_TOKEN_TTL_MS, type EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

/**
 * Phát hành link đặt mật khẩu dùng một lần (ADR 0022). Gửi email là việc của caller, sau khi giao dịch phát hành
 * đã commit. Ticket 103 chuyển đăng ký và quên mật khẩu sang đây; 97 dùng cho Lời mời.
 */
@Injectable()
export class EmailLinkService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly emailTokens: EmailTokenRepository,
    private readonly tokenService: TokenService,
    private readonly transactionRunner: TransactionRunner,
    private readonly config: ConfigService,
    private readonly clock: Clock,
  ) {}

  /**
   * Cho caller đã khoá dòng và kiểm trạng thái trong cùng giao dịch (mời, gửi lại, đổi email Staff, đăng ký mới):
   * trạng thái sai ở đây là lỗi lập trình, nên ném `Error` thường (500), không phải lỗi nghiệp vụ.
   */
  async issueSetPasswordLink(accountId: string, type: EmailTokenType): Promise<string> {
    const link = await this.issue(accountId, type);
    if (!link) throw new Error(`Account #${accountId} cannot receive a ${type} link`);
    return link;
  }

  /**
   * Cho caller đọc Tài khoản trước khi khoá (quên mật khẩu, gửi lại Link kích hoạt). Dưới khoá, kiểm lại loại link với
   * trạng thái và email với `expectedEmail` caller đã đọc: khoá hoặc đổi email chạy trước thì không phát gì và trả
   * `null`. Nhờ vậy caller gửi thư tới đúng email của Tài khoản lúc phát link, và link đặt lại không sống lại khi Tài
   * khoản Hoạt động trở lại, kể cả khi chủ email mới đã chấp nhận Lời mời (Ticket 97).
   */
  tryIssueSetPasswordLink(accountId: string, type: EmailTokenType, expectedEmail: string): Promise<string | null> {
    return this.issue(accountId, type, expectedEmail);
  }

  /**
   * Thu hồi token cùng loại còn dùng được rồi tạo token mới, sau khi khoá dòng `users`: hai lần phát hành đồng
   * thời chạy tuần tự, chỉ link cuối còn hiệu lực. Trả link chứa raw token; DB chỉ lưu hash.
   */
  private async issue(accountId: string, type: EmailTokenType, expectedEmail?: string): Promise<string | null> {
    const { rawToken, tokenHash } = this.tokenService.generateOpaqueToken();
    const role = await this.transactionRunner.run(async () => {
      const account = await this.accounts.findById(accountId, { lockForUpdate: true });
      if (!account) throw new NotFoundError(`Account #${accountId} not found`);
      if (!accountAcceptsToken(type, account)) return null;
      if (expectedEmail !== undefined && account.email !== expectedEmail) return null;
      await this.emailTokens.replace(accountId, type, tokenHash, new Date(this.clock.now().getTime() + EMAIL_TOKEN_TTL_MS[type]));
      return account.role;
    });
    return role ? this.setPasswordUrl(role, rawToken) : null;
  }

  /** Trang quên mật khẩu đúng bề mặt của Tài khoản, cho thư "có người thử đăng ký". */
  forgotPasswordUrl(role: AccountType): string {
    return `${this.baseUrl(role)}/forgot-password`;
  }

  private setPasswordUrl(role: AccountType, rawToken: string): string {
    return `${this.baseUrl(role)}/set-password?token=${rawToken}`;
  }

  /** Khách hàng mở link trên Storefront, Tài khoản nội bộ trên CMS; không chọn bề mặt từ dữ liệu client. */
  private baseUrl(role: AccountType): string {
    const base =
      role === 'CUSTOMER'
        ? this.config.get<string>('FRONTEND_URL', 'http://localhost:3000')
        : this.config.get<string>('CMS_URL', 'http://localhost:3001');
    return base.replace(/\/+$/, '');
  }
}
