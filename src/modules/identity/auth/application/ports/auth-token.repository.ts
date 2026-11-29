import type {
  EmailVerificationRecord,
  PasswordResetRecord,
  RefreshSession,
} from '#src/modules/identity/auth/domain/auth-token.model.js';

/** Mọi đọc/ghi `refresh_tokens`, `email_verification_tokens` và `password_reset_tokens` (chỉ lưu hash). */
export abstract class AuthTokenRepository {
  /** Xoá mọi code chưa xác minh của Tài khoản rồi tạo code mới (hai lệnh ghi theo thứ tự này). */
  abstract replaceEmailVerification(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findLatestEmailVerification(userId: string): Promise<EmailVerificationRecord | null>;
  /** Tăng `attempts` chỉ khi còn dưới `maxAttempts` (điều kiện nằm trong WHERE để tránh race). */
  abstract incrementEmailVerificationAttempts(id: string, maxAttempts: number): Promise<void>;
  /** `true` khi request này là request đầu tiên đánh dấu code đã dùng. */
  abstract claimEmailVerification(id: string): Promise<boolean>;

  /** Xoá mọi token chưa dùng của Tài khoản rồi tạo token mới. */
  abstract replacePasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findPasswordReset(tokenHash: string): Promise<PasswordResetRecord | null>;
  /** `true` khi request này là request đầu tiên đánh dấu token đã dùng. */
  abstract claimPasswordReset(id: string): Promise<boolean>;

  abstract createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findRefreshSession(tokenHash: string): Promise<RefreshSession | null>;
  /** `true` khi request này là request đầu tiên thu hồi token (xoay vòng). */
  abstract claimRefreshToken(id: string): Promise<boolean>;
  abstract revokeRefreshToken(tokenHash: string): Promise<void>;
  /** Thu hồi mọi refresh token còn hiệu lực của các Tài khoản. */
  abstract revokeRefreshTokensOf(userIds: string[]): Promise<void>;
}
