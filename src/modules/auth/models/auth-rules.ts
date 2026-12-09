// Phản hồi chung cho mọi request đăng ký hợp lệ, dù email mới, đang Chờ kích hoạt hay đã thuộc Tài khoản khác
// (BR-AUTH-01, business/07 §3.1).
export const REGISTER_MESSAGE = 'Check your email to activate your account.';

// Phản hồi chung của gửi lại Link kích hoạt, dù email có Tài khoản Chờ kích hoạt hay không.
export const GENERIC_RESEND_ACTIVATION_MESSAGE = 'If the email belongs to an account awaiting activation, a new activation link has been sent.';

// Cùng tinh thần: message chung cho forgotPassword() dù email tồn tại hay không, chống enumeration (quyết định #10).
export const GENERIC_FORGOT_PASSWORD_MESSAGE = 'If the email exists, a password reset link has been sent.';

// Đăng ký thiếu đồng ý hoặc phiên bản chính sách không khớp (CMP-01, ADR 0026). Kiểm trước khi phân nhánh email.
export const CONSENT_REQUIRED_MESSAGE = 'Consent to the current privacy policy is required';

export const EMAIL_IN_USE_MESSAGE = 'Email is already in use';

// Bất biến Admin duy nhất (ADR 0023): Tài khoản `ADMIN` không bao giờ bị vô hiệu hoá.
export const ADMIN_NOT_DISABLED = 'The Admin account cannot be disabled';
