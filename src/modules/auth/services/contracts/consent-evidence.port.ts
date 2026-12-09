/** Kênh `auth` thu đồng ý: đăng ký mới, hoặc bù đồng ý khi kích hoạt Tài khoản thiếu bằng chứng (ADR 0026). */
export type ConsentEvidenceChannel = 'SIGNUP' | 'ACCOUNT';

/**
 * Bằng chứng đồng ý xử lý dữ liệu mà `auth` cần khi đăng ký và kích hoạt. `auth` khai báo Port; adapter thuộc
 * `compliance` (`administration`), ghép tại `src/composition/consent-evidence.module.ts`. Ngoại lệ có giới hạn của
 * ADR 0026: `auth` không import module `administration`. Gọi trong giao dịch của `auth`; adapter tự nhập vào.
 */
export abstract class ConsentEvidence {
  /** Phiên bản chính sách client đã hiển thị có đúng bản Backend chấp nhận khi thu đồng ý mới không. */
  abstract acceptsPolicyVersion(policyVersion: string | undefined): boolean;
  /** Tài khoản có quyết định đồng ý `data_processing` còn hiệu lực không. */
  abstract hasDataProcessingConsent(accountId: string): Promise<boolean>;
  abstract recordDataProcessingConsent(accountId: string, policyVersion: string, channel: ConsentEvidenceChannel): Promise<void>;
}
