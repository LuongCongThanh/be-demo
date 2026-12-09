import { Injectable } from '@nestjs/common';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';
import type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';

export type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';

/**
 * Class công khai duy nhất của `administration`. Hiện chỉ có Bằng chứng đồng ý của `compliance` (Ticket 103), ghép
 * vào Port `ConsentEvidence` của `auth` tại composition root (`src/composition/`, ADR 0026); Ticket 36 dùng lại
 * cho checkout.
 */
@Injectable()
export class AdministrationService {
  constructor(private readonly consents: ConsentService) {}

  acceptsPolicyVersion(policyVersion: string | undefined): boolean {
    return this.consents.acceptsPolicyVersion(policyVersion);
  }

  hasDataProcessingConsent(userId: string): Promise<boolean> {
    return this.consents.hasDataProcessingConsent(userId);
  }

  recordDataProcessingConsent(userId: string, policyVersion: string, channel: ConsentChannel): Promise<void> {
    return this.consents.recordDataProcessingConsent(userId, policyVersion, channel);
  }
}
