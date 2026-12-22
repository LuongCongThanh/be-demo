import { Injectable } from '@nestjs/common';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';
import type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';
import type { OperationalSettings } from '#src/modules/administration/settings/models/setting-keys.js';
import { SettingsService } from '#src/modules/administration/settings/services/settings.service.js';

export type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';
export type { OperationalSettings } from '#src/modules/administration/settings/models/setting-keys.js';

/**
 * Class công khai duy nhất của `administration`: Bằng chứng đồng ý của `compliance` (Ticket 103), ghép vào Port
 * `ConsentEvidence` của `auth`, và Cấu hình vận hành (Ticket 89), ghép vào Port `CheckoutSettings` của `checkout`. Cả hai
 * ghép ở composition root (`src/composition/`, ADR 0026, ADR 0036): module nghiệp vụ không import `administration`.
 */
@Injectable()
export class AdministrationService {
  constructor(
    private readonly consents: ConsentService,
    private readonly settings: SettingsService,
  ) {}

  hasDataProcessingConsent(userId: string): Promise<boolean> {
    return this.consents.hasDataProcessingConsent(userId);
  }

  recordDataProcessingConsent(userId: string, channel: ConsentChannel): Promise<void> {
    return this.consents.recordDataProcessingConsent(userId, channel);
  }

  hasMarketingDecision(userId: string): Promise<boolean> {
    return this.consents.hasMarketingDecision(userId);
  }

  recordMarketingChoice(userId: string, granted: boolean, channel: ConsentChannel): Promise<void> {
    return this.consents.recordMarketingChoice(userId, granted, channel);
  }

  /** Đọc DB mỗi lần, không cache (Ticket 89 Q6): Tính thử tạo sau lần sửa dùng ngay giá trị mới. */
  getOperationalSettings(): Promise<OperationalSettings> {
    return this.settings.getOperationalSettings();
  }
}
