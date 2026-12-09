// Code 6 chữ số chỉ có 1.000.000 khả năng, khác với raw token 32-byte cũ,
// nên có thể bị brute-force trong thời gian hết hạn nếu không giới hạn số
// lần đoán sai.
export const MAX_VERIFY_ATTEMPTS = 5;

// Message chung cho resendVerification() dù email không tồn tại, đã verify
// rồi, hay vừa được cấp code mới.
export const GENERIC_RESEND_MESSAGE = 'If the email exists and is not yet verified, a new verification email has been sent.';

// Cùng tinh thần GENERIC_RESEND_MESSAGE: message chung cho forgotPassword() dù
// email tồn tại hay không, chống enumeration (quyết định #10).
export const GENERIC_FORGOT_PASSWORD_MESSAGE = 'If the email exists, a password reset link has been sent.';

export const EMAIL_IN_USE_MESSAGE = 'Email is already in use';

// Bất biến Admin duy nhất (ADR 0023): Tài khoản `ADMIN` không bao giờ bị vô hiệu hoá.
export const ADMIN_NOT_DISABLED = 'The Admin account cannot be disabled';
