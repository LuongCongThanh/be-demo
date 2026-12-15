import { Injectable } from '@nestjs/common';
import { AccountLifecycleService, type DisableAccountInput } from '#src/modules/auth/services/account/account-lifecycle.service.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';
import type { AccountDisablementView } from '#src/modules/auth/models/account-disablement.model.js';
import type { AccountStatus, SignInMethods } from '#src/modules/auth/models/account.model.js';
import type { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';
import type { InvitationView } from '#src/modules/auth/models/invitation.model.js';

export type { AccountDisablementView } from '#src/modules/auth/models/account-disablement.model.js';
export type { AccountStatus, SignInMethods } from '#src/modules/auth/models/account.model.js';
export type { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';
export { INVITATION_STATUSES } from '#src/modules/auth/models/invitation.model.js';
export type { InvitationStatus, InvitationView } from '#src/modules/auth/models/invitation.model.js';
export type { DisableAccountInput } from '#src/modules/auth/services/account/account-lifecycle.service.js';

/**
 * Phần công khai của `auth` cho module khác (hiện chỉ `user-profile`). `auth` sở hữu các cột đăng nhập
 * của `users` (email, mật khẩu, trạng thái, `session_version`, loại Tài khoản), Phiên đăng nhập và Lần khoá;
 * module khác đổi những thứ đó qua đây, không ghi thẳng. Hàm ghi gia nhập giao dịch đang mở của caller: caller khoá
 * dòng `users` (khi sửa Tài khoản đã có) và ghi audit trong cùng giao dịch, rồi gửi thư sau commit.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly emailLinks: EmailLinkService,
    private readonly lifecycle: AccountLifecycleService,
  ) {}

  /** Phát hành link đặt mật khẩu dùng một lần (trả URL có raw token); link cũ cùng loại của Tài khoản hết hiệu lực. */
  issueSetPasswordLink(accountId: string, type: EmailTokenType): Promise<string> {
    return this.emailLinks.issueSetPasswordLink(accountId, type);
  }

  /** Quản lý shop Chờ kích hoạt, chưa mật khẩu và họ tên (US-1001 AC1). Email đã dùng: `409`. Trả id. */
  createInvitedStaff(email: string): Promise<string> {
    return this.lifecycle.createInvitedStaff(email);
  }

  /**
   * Đổi email, xoá mật khẩu, mọi phiên và link cũ mất hiệu lực (US-1001 AC5); về Chờ kích hoạt trừ khi đang Vô hiệu
   * hoá. Email đã dùng: `409`. Trả trạng thái sau khi đổi.
   */
  changeStaffEmail(accountId: string, email: string): Promise<AccountStatus> {
    return this.lifecycle.changeStaffEmail(accountId, email);
  }

  /** Vô hiệu hoá và ghi một Lần khoá; Tài khoản `ADMIN`: `409`. */
  disableAccount(input: DisableAccountInput): Promise<void> {
    return this.lifecycle.disableAccount(input);
  }

  /** Bật lại: có mật khẩu hoặc Google thì Hoạt động, không thì Chờ kích hoạt. Trả trạng thái mới. */
  enableAccount(accountId: string): Promise<AccountStatus> {
    return this.lifecycle.enableAccount(accountId);
  }

  /** Lời mời gần nhất theo id Tài khoản; Tài khoản chưa từng được mời không có khoá trong Map. */
  invitationsOf(accountIds: string[]): Promise<Map<string, InvitationView>> {
    return this.lifecycle.invitationsOf(accountIds);
  }

  /** Có mật khẩu và có liên kết Google hay không. Tài khoản không tồn tại: `404`. */
  signInMethodsOf(accountId: string): Promise<SignInMethods> {
    return this.lifecycle.signInMethodsOf(accountId);
  }

  /** Lần khoá gần nhất (lý do, lúc nào, ai khoá); `null` khi chưa từng bị khoá. */
  lastDisablementOf(accountId: string): Promise<AccountDisablementView | null> {
    return this.lifecycle.lastDisablementOf(accountId);
  }

  /** Gửi thư Lời mời; gọi sau khi giao dịch phát hành link đã commit. Lỗi gửi chỉ log. */
  deliverInvitation(email: string, link: string): Promise<void> {
    return this.lifecycle.deliverInvitation(email, link);
  }
}
