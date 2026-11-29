import { Injectable, Logger } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';
import { sendBestEffort } from '#src/modules/identity/auth/application/send-best-effort.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import { GENERIC_RESEND_MESSAGE, MAX_VERIFY_ATTEMPTS } from '#src/modules/identity/auth/domain/auth-rules.js';

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly tokens: AuthTokenRepository,
    private readonly tokenService: TokenService,
    private readonly mailSender: MailSender,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async verifyEmail(input: { email: string; code: string }): Promise<{ message: string }> {
    // Code 6 chữ số (chỉ 1.000.000 khả năng) không đủ unique để tự nó định
    // danh 1 record an toàn — khác với raw token 32-byte cũ — nên tìm code
    // đang chờ của user theo userId trước (chỉ có tối đa 1, vì
    // createEmailVerificationToken() đã xóa mọi token chưa verify trước đó),
    // rồi so hash tại đây. Cách này cũng cho phép đếm cả lượt đoán sai vào
    // `attempts`, điều mà lookup theo tokenHash không làm được (code sai thì
    // đơn giản là không match row nào).
    const user = await this.accounts.findByEmail(input.email);
    const record = user ? await this.tokens.findLatestEmailVerification(user.id) : null;

    if (!record) {
      // Cùng 1 lỗi cho cả 2 trường hợp email không tồn tại hoặc không có
      // code đang chờ — không lộ ra là trường hợp nào.
      throw new NotFoundError('Invalid email or code');
    }
    if (record.verifiedAt) {
      // Chống replay: code đã dùng rồi, gọi lại lần 2 phải bị reject
      // (không phải hành vi idempotent).
      throw new InvalidInputError('Code already used');
    }
    if (record.expiresAt < new Date()) {
      throw new InvalidInputError('Code has expired');
    }
    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      throw new InvalidInputError('Too many attempts. Request a new code.');
    }

    if (this.tokenService.hashRawToken(input.code) !== record.tokenHash) {
      // Vẫn tính lượt đoán sai này dù code không hợp lệ — đây chính là cách
      // giới hạn brute-force code 6 chữ số trong thời gian hết hạn. Điều kiện
      // `attempts < MAX` nằm trong WHERE của adapter để DB tự xử lý atomic,
      // tránh nhiều request đoán sai đồng thời đẩy attempts vượt giới hạn.
      await this.tokens.incrementEmailVerificationAttempts(record.id, MAX_VERIFY_ATTEMPTS);
      throw new NotFoundError('Invalid email or code');
    }

    const wonRace = await this.claimEmailVerification(record.id, record.userId);
    if (!wonRace) {
      throw new InvalidInputError('Code already used');
    }

    return { message: 'Email verified successfully' };
  }

  // Read ở caller không atomic với update ở đây, nên 2 request đồng thời cho
  // cùng 1 token đều có thể pass check record.verifiedAt trước khi cái nào
  // commit. Chống race này bằng cách "claim" token qua conditional update
  // (`verifiedAt: null` trong WHERE) trong transaction: DB tự đảm bảo chỉ 1
  // caller thắng. Nếu thua race, không cần undo gì thêm.
  private claimEmailVerification(tokenId: string, userId: string): Promise<boolean> {
    return this.transactionRunner.run(async () => {
      if (!(await this.tokens.claimEmailVerification(tokenId))) return false;
      await this.accounts.markEmailVerified(userId);
      return true;
    });
  }

  async resendVerification(input: { email: string }): Promise<{ message: string }> {
    const user = await this.accounts.findByEmail(input.email);

    if (!user || user.emailVerifiedAt) {
      return { message: GENERIC_RESEND_MESSAGE };
    }

    const rawCode = await this.tokenService.createEmailVerificationToken(user.id);
    await sendBestEffort(
      this.logger,
      () => this.mailSender.sendVerificationEmail(user.email, rawCode),
      `Failed to send verification email to ${user.email}`,
    );

    return { message: GENERIC_RESEND_MESSAGE };
  }
}
