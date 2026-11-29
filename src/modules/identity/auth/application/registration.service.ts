import { Injectable, Logger } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import { sendBestEffort } from '#src/modules/identity/auth/application/send-best-effort.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import { EMAIL_IN_USE_MESSAGE } from '#src/modules/identity/auth/domain/auth-rules.js';

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  phone: string;
}

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly mailSender: MailSender,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async register(input: RegisterInput): Promise<{ id: string; email: string }> {
    // Kiểm tra email trùng tường minh (thay vì dựa vào DB unique constraint
    // throw lỗi) để trả 409 rõ ràng trước khi tốn công hash/ghi DB, và đúng
    // theo decision #10: register cần lỗi "email đã tồn tại" rõ ràng, khác
    // với forgot-password hay resend-verification (cố tình giấu việc email
    // có tồn tại hay không).
    if (await this.accounts.findByEmail(input.email)) {
      throw new ConflictError(EMAIL_IN_USE_MESSAGE);
    }

    // Hash password tốn CPU và không đụng tới DB, nên làm trước (và ngoài)
    // transaction, tránh giữ transaction DB mở trong lúc argon2 chạy.
    const passwordHash = await this.passwordService.hash(input.password);

    // Check findByEmail ở trên chỉ chặn được phần lớn trường hợp trùng; 2 request đồng thời cùng email đều có
    // thể pass check đó, nên unique constraint của DB mới là chốt chặn thật sự: adapter đổi race đó thành
    // cùng lỗi 409 (chỉ khi constraint bị vi phạm đúng là `email`, không phải `tokenHash` của code xác minh).
    const { user, rawCode } = await this.transactionRunner.run(async () => {
      const createdUser = await this.accounts.createCustomer({
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        phone: input.phone,
      });
      const code = await this.tokenService.createEmailVerificationToken(createdUser.id);
      return { user: createdUser, rawCode: code };
    });

    // Gửi email là external call, phải chạy SAU khi transaction đã commit —
    // không bao giờ đặt trong transaction (SMTP chậm/treo sẽ giữ lock DB).
    // Lỗi ở đây chỉ log lại, không rollback hay fail request: user đã tạo
    // thành công và có thể dùng "resend verification" để nhận code mới.
    await sendBestEffort(
      this.logger,
      () => this.mailSender.sendVerificationEmail(user.email, rawCode),
      `Failed to send verification email to ${user.email}`,
    );

    return { id: user.id, email: user.email };
  }
}
