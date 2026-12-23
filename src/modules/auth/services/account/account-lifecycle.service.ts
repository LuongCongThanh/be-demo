import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AccountDisablementRepository } from '#src/modules/auth/services/contracts/account-disablement.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { sendBestEffort } from '#src/modules/auth/utils/send-best-effort.util.js';
import type { AccountDisablementView } from '#src/modules/auth/models/account-disablement.model.js';
import type { AccountStatus, SignInMethods } from '#src/modules/auth/models/account.model.js';
import { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';
import { invitationViewOf, type InvitationView } from '#src/modules/auth/models/invitation.model.js';
import { ADMIN_NOT_DISABLED, EMAIL_IN_USE_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

export interface DisableAccountInput {
  accountId: string;
  actorId: string;
  /** Không bắt buộc với Quản lý shop; Ticket 101 bắt buộc với Khách hàng ở tầng gọi. */
  reason?: string | null;
}

/**
 * Tạo, đổi email, vô hiệu hoá và bật lại Tài khoản do back-office điều khiển (Ticket 97). Mỗi hàm mở `run()` nên gia
 * nhập giao dịch của caller: caller khoá dòng `users` trước, rồi ghi audit trong cùng giao dịch.
 */
@Injectable()
export class AccountLifecycleService {
  private readonly logger = new Logger(AccountLifecycleService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly disablements: AccountDisablementRepository,
    private readonly refreshTokens: AuthTokenRepository,
    private readonly emailTokens: EmailTokenRepository,
    private readonly mailer: MailSender,
    private readonly transactionRunner: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Email đã thuộc bất kỳ Tài khoản nào (kể cả Khách hàng): `409`, ngoại lệ duy nhất của BR-AUTH-01. */
  createInvitedStaff(email: string): Promise<string> {
    return this.transactionRunner.run(async () => {
      if (await this.accounts.findByEmail(email)) throw new ConflictError(EMAIL_IN_USE_MESSAGE);
      return this.accounts.createInvitedStaff(email);
    });
  }

  /**
   * Mọi phiên và link cũ mất hiệu lực, mật khẩu bị xoá (US-1001 AC5). Về Chờ kích hoạt để caller phát Lời mời mới tới
   * email mới trong cùng giao dịch; Tài khoản đang Vô hiệu hoá giữ nguyên trạng thái (đổi email không được mở khoá),
   * Admin bật lại rồi gửi Lời mời. Trả trạng thái sau khi đổi.
   */
  changeStaffEmail(accountId: string, email: string): Promise<AccountStatus> {
    return this.transactionRunner.run(async () => {
      const owner = await this.accounts.findByEmail(email);
      if (owner && owner.id !== accountId) throw new ConflictError(EMAIL_IN_USE_MESSAGE);
      const status: AccountStatus = (await this.accounts.getById(accountId)).status === 'DISABLED' ? 'DISABLED' : 'PENDING';
      await this.accounts.changeEmail(accountId, email, status);
      await this.refreshTokens.revokeRefreshTokensOf([accountId]);
      await this.emailTokens.revokeAllUsable(accountId);
      return status;
    });
  }

  /** `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi link email, ghi một Lần khoá (BR-AUTH-06). */
  disableAccount(input: DisableAccountInput): Promise<void> {
    return this.transactionRunner.run(async () => {
      if ((await this.accounts.findSessionState(input.accountId))?.role === 'ADMIN') throw new ConflictError(ADMIN_NOT_DISABLED);
      await this.accounts.updateStatus(input.accountId, 'DISABLED');
      await this.refreshTokens.revokeRefreshTokensOf([input.accountId]);
      await this.emailTokens.revokeAllUsable(input.accountId);
      await this.disablements.record({ userId: input.accountId, disabledBy: input.actorId, reason: input.reason ?? null });
    });
  }

  /**
   * Có cách đăng nhập thì về Hoạt động, chưa có thì Chờ kích hoạt. Trả trạng thái mới. Google chỉ tính cho Khách hàng:
   * Tài khoản nội bộ không đăng nhập bằng Google được, nên nội bộ chỉ có Google mà về Hoạt động sẽ không vào được.
   */
  enableAccount(accountId: string): Promise<AccountStatus> {
    return this.transactionRunner.run(async () => {
      const account = await this.accounts.getById(accountId);
      const canSignIn = !!account.passwordHash || (account.role === 'CUSTOMER' && !!account.googleSubject);
      const status: AccountStatus = canSignIn ? 'ACTIVE' : 'PENDING';
      await this.accounts.updateStatus(accountId, status);
      return status;
    });
  }

  /** Cách đăng nhập Tài khoản đang có (US-507 AC3); Tài khoản không tồn tại thì 404. */
  async signInMethodsOf(accountId: string): Promise<SignInMethods> {
    const account = await this.accounts.findById(accountId);
    if (!account) throw new NotFoundError('Account not found');
    return { hasPassword: account.passwordHash !== null, googleLinked: account.googleSubject !== null };
  }

  /** Lần khoá gần nhất (kể cả đã mở khoá sau đó); `null` khi chưa từng bị khoá (Ticket 101, Q7). */
  lastDisablementOf(accountId: string): Promise<AccountDisablementView | null> {
    return this.disablements.findLatest(accountId);
  }

  /** Lời mời gần nhất của từng Tài khoản; Tài khoản chưa từng được mời không có trong kết quả. */
  async invitationsOf(accountIds: string[]): Promise<Map<string, InvitationView>> {
    const now = this.clock.now();
    const latest = await this.emailTokens.findLatestOfType(accountIds, EmailTokenType.INVITATION);
    return new Map(latest.map((token) => [token.userId, invitationViewOf(token, now)]));
  }

  /** Gửi sau commit; lỗi gửi chỉ log, Admin gửi lại Lời mời được. */
  deliverInvitation(email: string, link: string): Promise<void> {
    return sendBestEffort(this.logger, () => this.mailer.sendStaffInvitation(email, link), 'Failed to send a staff invitation email');
  }
}
