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

/**
 * Kích hoạt Tài khoản (link email hoặc Google): đã có Bằng chứng đồng ý còn hiệu lực thì `null` (không ghi thêm thay
 * chủ Tài khoản); chưa có thì như `requireConsent` và trả phiên bản cần ghi kênh `ACCOUNT`.
 */
export async function requireConsentUnlessRecorded(
  consents: ConsentEvidence,
  accountId: string,
  consent: boolean | undefined,
  policyVersion: string | undefined,
): Promise<string | null> {
  if (await consents.hasDataProcessingConsent(accountId)) return null;
  return requireConsent(consents, consent, policyVersion);
}
