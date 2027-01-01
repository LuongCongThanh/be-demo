/**
 * Lỗi nghiệp vụ dùng chung cho `domain/` và `application/`. Không import
 * NestJS: `AllExceptionsFilter` (lớp HTTP) đổi từng loại sang status tương ứng.
 */
/**
 * Mã ổn định cho lỗi mà client phải rẽ nhánh giao diện (ADR 0025). Thuộc API Contract: đổi hoặc bỏ một mã là
 * Breaking Change. Lỗi chống dò tài khoản (BR-AUTH-01, BR-AUTH-08) không bao giờ có mã.
 */
export const ERROR_CODES = [
  'invalid_link',
  'consent_required',
  'password_not_set',
  'current_password_incorrect',
  'invalid_transition',
  'invalid_province',
  'invalid_ward',
  'invalid_ghn_ward',
  'shipment_in_progress',
  'shipment_creation_pending',
  'flag_already_resolved',
  'contact_not_editable',
  'return_not_allowed',
  'return_quantity_exceeded',
  'return_reason_not_allowed',
  'refund_exceeds_received',
  'refund_already_recorded',
  'restock_not_awaited',
  'shipment_exception_open',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface BusinessErrorOptions extends ErrorOptions {
  code?: ErrorCode;
}

export abstract class BusinessError extends Error {
  readonly code?: ErrorCode;

  constructor(message: string, options?: BusinessErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = options?.code;
  }
}

/** HTTP 404. */
export class NotFoundError extends BusinessError {}

/** HTTP 409. */
export class ConflictError extends BusinessError {}

/** HTTP 400. */
export class InvalidInputError extends BusinessError {}

/** HTTP 422. */
export class UnprocessableError extends BusinessError {}

/** HTTP 401. */
export class UnauthenticatedError extends BusinessError {}

/** HTTP 403. */
export class ForbiddenError extends BusinessError {}

/** HTTP 503: dịch vụ ngoài (ví dụ Cổng thanh toán) không dùng được hoặc thiếu cấu hình. */
export class UnavailableError extends BusinessError {}
