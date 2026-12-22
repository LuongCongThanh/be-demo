/** Mục đích của Bằng chứng đồng ý (CMP-01..03). */
export type ConsentPurpose = 'DATA_PROCESSING' | 'MARKETING_EMAIL';

/** Kênh thu đồng ý: đăng ký mới, hoặc bù/đổi từ Tài khoản (ADR 0026); checkout không hỏi (CMP-01, ADR 0027). */
export type ConsentChannel = 'SIGNUP' | 'ACCOUNT';

/** Một dòng `consents` mới của Tài khoản. Bằng chứng chỉ thêm, không sửa (CMP-02). */
export interface NewAccountConsent {
  userId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  /** `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi; client không gửi phiên bản (ADR 0030). */
  policyVersion: string;
  channel: ConsentChannel;
}

/** Dòng mới nhất của một mục đích: nhận hay từ chối, và lúc ghi. */
export interface ConsentDecision {
  granted: boolean;
  decidedAt: Date;
}

/** Lựa chọn email marketing hiện tại của Khách hàng; cả hai `null` khi chưa chọn lần nào (US-509 AC2). */
export interface MarketingChoice {
  granted: boolean | null;
  decidedAt: Date | null;
}
