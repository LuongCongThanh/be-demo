/** Ngôn ngữ thư: Khách hàng theo ngôn ngữ đã chọn, Tài khoản nội bộ luôn tiếng Việt (business/07 §5). */
export type MailLocale = 'vi' | 'en';

export interface MailContent {
  subject: string;
  html: string;
  text: string;
}

type Copy = { subject: string; intro: string; action: string; expiry: string };

function render(copy: Copy, link: string): MailContent {
  return {
    subject: copy.subject,
    html: `<p>${copy.intro}</p><p><a href="${link}">${copy.action}</a></p><p>${copy.expiry}</p>`,
    text: `${copy.intro}\n\n${copy.action}: ${link}\n\n${copy.expiry}`,
  };
}

const ACTIVATION: Record<MailLocale, Copy> = {
  vi: {
    subject: 'Kích hoạt tài khoản của bạn',
    intro: 'Mở link dưới đây để đặt mật khẩu và kích hoạt tài khoản.',
    action: 'Kích hoạt tài khoản',
    expiry: 'Link chỉ dùng được một lần và hết hạn sau 24 giờ. Nếu bạn không đăng ký, hãy bỏ qua thư này.',
  },
  en: {
    subject: 'Activate your account',
    intro: 'Open the link below to set your password and activate your account.',
    action: 'Activate account',
    expiry: 'The link works once and expires in 24 hours. If you did not sign up, ignore this email.',
  },
};

const PASSWORD_RESET: Record<MailLocale, Copy> = {
  vi: {
    subject: 'Đặt lại mật khẩu',
    intro: 'Mở link dưới đây để đặt mật khẩu mới. Mọi phiên đăng nhập cũ sẽ bị đăng xuất.',
    action: 'Đặt lại mật khẩu',
    expiry: 'Link chỉ dùng được một lần và hết hạn sau 1 giờ. Nếu bạn không yêu cầu, hãy bỏ qua thư này.',
  },
  en: {
    subject: 'Reset your password',
    intro: 'Open the link below to set a new password. Every existing session will be signed out.',
    action: 'Reset password',
    expiry: 'The link works once and expires in 1 hour. If you did not ask for this, ignore this email.',
  },
};

// Lời mời chỉ gửi Quản lý shop (Tài khoản nội bộ), luôn tiếng Việt (business/07 §5).
const STAFF_INVITATION: Copy = {
  subject: 'Lời mời quản lý shop',
  intro: 'Bạn được mời làm Quản lý shop. Mở link dưới đây để đặt mật khẩu và đăng nhập trang quản trị.',
  action: 'Chấp nhận lời mời',
  expiry: 'Link chỉ dùng được một lần và hết hạn sau 24 giờ. Nếu bạn không mong đợi lời mời này, hãy bỏ qua thư này.',
};

const SIGNUP_ATTEMPT: Record<MailLocale, Copy> = {
  vi: {
    subject: 'Có người vừa thử đăng ký bằng email của bạn',
    intro: 'Ai đó vừa thử đăng ký tài khoản mới bằng email này, nhưng email đã có tài khoản. Nếu không phải bạn, hãy bỏ qua thư này.',
    action: 'Quên mật khẩu? Đặt lại tại đây',
    expiry: 'Tài khoản của bạn không thay đổi.',
  },
  en: {
    subject: 'Someone tried to sign up with your email',
    intro: 'Someone just tried to create a new account with this email, which already has an account. If it was not you, ignore this email.',
    action: 'Forgot your password? Reset it here',
    expiry: 'Your account has not changed.',
  },
};

export const activationMail = (link: string, locale: MailLocale): MailContent => render(ACTIVATION[locale], link);
export const passwordResetMail = (link: string, locale: MailLocale): MailContent => render(PASSWORD_RESET[locale], link);
export const staffInvitationMail = (link: string): MailContent => render(STAFF_INVITATION, link);
export const signupAttemptMail = (forgotPasswordUrl: string, locale: MailLocale): MailContent => render(SIGNUP_ATTEMPT[locale], forgotPasswordUrl);
