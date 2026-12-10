import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';

/**
 * Bằng chứng đồng ý xử lý dữ liệu (CMP-01, CMP-02; ADR 0026). Gọi trong giao dịch của caller (đăng ký, kích hoạt);
 * không tự mở giao dịch.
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
}
