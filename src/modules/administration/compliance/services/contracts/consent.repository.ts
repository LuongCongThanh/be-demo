import type { ConsentDecision, ConsentPurpose, NewAccountConsent } from '#src/modules/administration/compliance/models/consent.model.js';

/** Đọc/ghi `consents`. Chỉ thêm dòng; adapter tự nhập vào giao dịch đang mở của caller. */
export abstract class ConsentRepository {
  abstract append(consent: NewAccountConsent): Promise<void>;
  /** `granted` của dòng mới nhất cùng mục đích của Tài khoản; `null` khi chưa có dòng nào. */
  abstract latestDecision(userId: string, purpose: ConsentPurpose): Promise<boolean | null>;
  /** Dòng mới nhất cùng mục đích của Tài khoản kèm thời điểm ghi; `null` khi chưa có dòng nào. */
  abstract latestChoice(userId: string, purpose: ConsentPurpose): Promise<ConsentDecision | null>;
}
