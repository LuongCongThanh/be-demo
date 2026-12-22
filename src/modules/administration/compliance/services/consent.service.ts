import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import type { ConsentChannel, MarketingChoice } from '#src/modules/administration/compliance/models/consent.model.js';

/**
 * Bằng chứng đồng ý xử lý dữ liệu và lựa chọn email marketing (CMP-01..03; ADR 0026). Gọi trong giao dịch của caller
 * (đăng ký, kích hoạt, đăng nhập Google); không tự mở giao dịch.
 */
@Injectable()
export class ConsentService {
  constructor(
    private readonly consents: ConsentRepository,
    private readonly config: ConfigService,
  ) {}

  /**
   * Quyết định đồng ý `data_processing` còn hiệu lực: dòng mới nhất của Tài khoản là `granted=true`. Một lần rút
   * đồng ý về sau làm dòng `granted=true` cũ hết tác dụng; đổi phiên bản cấu hình thì không.
   */
  async hasDataProcessingConsent(userId: string): Promise<boolean> {
    return (await this.consents.latestDecision(userId, 'DATA_PROCESSING')) === true;
  }

  /** Ghi đồng ý `data_processing` với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi (bắt buộc lúc khởi động; ADR 0030). */
  async recordDataProcessingConsent(userId: string, channel: ConsentChannel): Promise<void> {
    const policyVersion = this.config.getOrThrow<string>('PRIVACY_POLICY_VERSION');
    await this.consents.append({ userId, purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel });
  }

  /** Tài khoản đã có quyết định `marketing_email` nào chưa, nhận hay từ chối đều tính (US-502 AC3, Ticket 112 Q2). */
  async hasMarketingDecision(userId: string): Promise<boolean> {
    return (await this.consents.latestDecision(userId, 'MARKETING_EMAIL')) !== null;
  }

  /** Ghi lựa chọn email marketing thành một dòng riêng, với `PRIVACY_POLICY_VERSION` lúc ghi (CMP-03, ADR 0030). */
  async recordMarketingChoice(userId: string, granted: boolean, channel: ConsentChannel): Promise<void> {
    const policyVersion = this.config.getOrThrow<string>('PRIVACY_POLICY_VERSION');
    await this.consents.append({ userId, purpose: 'MARKETING_EMAIL', granted, policyVersion, channel });
  }

  /** Lựa chọn email marketing hiện tại cho cài đặt Tài khoản; chưa chọn lần nào thì `null` (US-509 AC2). */
  async getMarketingChoice(userId: string): Promise<MarketingChoice> {
    const latest = await this.consents.latestChoice(userId, 'MARKETING_EMAIL');
    return latest ?? { granted: null, decidedAt: null };
  }

  /**
   * Đổi hoặc rút lựa chọn từ cài đặt Tài khoản, kênh `ACCOUNT`. Mỗi lần đổi là một dòng riêng; gửi lại đúng giá trị
   * đang có thì không thêm dòng (Ticket 112 Q5).
   */
  async changeMarketingChoice(userId: string, granted: boolean): Promise<MarketingChoice> {
    const latest = await this.consents.latestChoice(userId, 'MARKETING_EMAIL');
    if (latest?.granted === granted) return latest;
    await this.recordMarketingChoice(userId, granted, 'ACCOUNT');
    return this.getMarketingChoice(userId);
  }
}
