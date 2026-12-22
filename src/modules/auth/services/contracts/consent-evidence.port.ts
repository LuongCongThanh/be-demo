/** Kênh `auth` thu đồng ý: đăng ký mới, hoặc bù đồng ý khi kích hoạt Tài khoản thiếu bằng chứng (ADR 0026). */
export type ConsentEvidenceChannel = 'SIGNUP' | 'ACCOUNT';

/**
 * Bằng chứng đồng ý xử lý dữ liệu mà `auth` cần khi đăng ký và kích hoạt. `auth` khai báo Port; adapter thuộc
 * `compliance` (`administration`), ghép tại `src/composition/consent-evidence.module.ts`. Ngoại lệ có giới hạn của
 * ADR 0026: `auth` không import module `administration`. Gọi trong giao dịch của `auth`; adapter tự nhập vào.
 */
export abstract class ConsentEvidence {
  /** Tài khoản có quyết định đồng ý `data_processing` còn hiệu lực không. */
  abstract hasDataProcessingConsent(accountId: string): Promise<boolean>;
  /** Ghi đồng ý với phiên bản chính sách đang hiệu lực lúc ghi (ADR 0030). */
  abstract recordDataProcessingConsent(accountId: string, channel: ConsentEvidenceChannel): Promise<void>;
  /** Tài khoản đã có lựa chọn email marketing nào chưa (nhận hay từ chối). */
  abstract hasMarketingDecision(accountId: string): Promise<boolean>;
  /** Ghi lựa chọn email marketing thành một Bằng chứng đồng ý riêng, với phiên bản chính sách lúc ghi (CMP-03). */
  abstract recordMarketingChoice(accountId: string, granted: boolean, channel: ConsentEvidenceChannel): Promise<void>;
}
