/** Mục đích của Bằng chứng đồng ý (CMP-01..03). */
export type ConsentPurpose = 'DATA_PROCESSING' | 'MARKETING_EMAIL';

/** Kênh thu đồng ý: đăng ký mới, hoặc bù/đổi từ Tài khoản (ADR 0026); checkout không hỏi (CMP-01, ADR 0027). */
export type ConsentChannel = 'SIGNUP' | 'ACCOUNT';

/** Một dòng `consents` mới của Tài khoản. Bằng chứng chỉ thêm, không sửa (CMP-02). */
export interface NewAccountConsent {
  userId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  /** Bản chính sách client đã hiển thị, đã được kiểm khớp phiên bản Backend chấp nhận. */
  policyVersion: string;
  channel: ConsentChannel;
}
