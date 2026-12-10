import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { CONSENT_REQUIRED_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

/**
 * Cổng thu đồng ý dùng chung cho đăng ký và kích hoạt (Ticket 103): cần `consent=true`, không thì
 * `400 consent_required`. Phiên bản chính sách do Backend ghi lúc lưu bằng chứng (ADR 0030).
 */
export function requireConsent(consent: boolean | undefined): void {
  if (consent !== true) throw new InvalidInputError(CONSENT_REQUIRED_MESSAGE, { code: 'consent_required' });
}

/**
 * Kích hoạt Tài khoản (link email hoặc Google): đã có Bằng chứng đồng ý còn hiệu lực thì `false` (không ghi thêm thay
 * chủ Tài khoản); chưa có thì như `requireConsent` và trả `true`: cần ghi kênh `ACCOUNT`.
 */
export async function requireConsentUnlessRecorded(consents: ConsentEvidence, accountId: string, consent: boolean | undefined): Promise<boolean> {
  if (await consents.hasDataProcessingConsent(accountId)) return false;
  requireConsent(consent);
  return true;
}
