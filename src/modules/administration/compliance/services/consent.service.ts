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
   * Phiên bản chính sách client gửi có đúng bản Backend đang chấp nhận khi thu đồng ý mới không. Không có mặc định:
   * `PRIVACY_POLICY_VERSION` bắt buộc lúc khởi động.
   */
  acceptsPolicyVersion(policyVersion: string | undefined): boolean {
    return policyVersion !== undefined && policyVersion === this.config.getOrThrow<string>('PRIVACY_POLICY_VERSION');
  }

  /**
   * Quyết định đồng ý `data_processing` còn hiệu lực: dòng mới nhất của Tài khoản là `granted=true`. Một lần rút
   * đồng ý về sau làm dòng `granted=true` cũ hết tác dụng; đổi phiên bản cấu hình thì không.
   */
  async hasDataProcessingConsent(userId: string): Promise<boolean> {
    return (await this.consents.latestDecision(userId, 'DATA_PROCESSING')) === true;
  }

  /** Ghi đồng ý `data_processing` đúng phiên bản client đã hiển thị. Caller đã kiểm `acceptsPolicyVersion`. */
  async recordDataProcessingConsent(userId: string, policyVersion: string, channel: ConsentChannel): Promise<void> {
    await this.consents.append({ userId, purpose: 'DATA_PROCESSING', granted: true, policyVersion, channel });
  }
}
