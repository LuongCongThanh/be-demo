import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { CONSENT_REQUIRED_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

/**
 * Cổng thu đồng ý dùng chung cho đăng ký và kích hoạt (Ticket 103): cần `consent=true` và đúng phiên bản Backend
 * đang chấp nhận, không thì `400 consent_required`. Trả phiên bản client đã hiển thị để ghi nguyên vào bằng chứng.
 */
export function requireConsent(consents: ConsentEvidence, consent: boolean | undefined, policyVersion: string | undefined): string {
  if (consent !== true || !policyVersion || !consents.acceptsPolicyVersion(policyVersion)) {
    throw new InvalidInputError(CONSENT_REQUIRED_MESSAGE, { code: 'consent_required' });
  }
  return policyVersion;
}
