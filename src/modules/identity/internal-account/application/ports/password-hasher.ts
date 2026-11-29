/** Băm mật khẩu cho Tài khoản nội bộ (cùng thuật toán với `PasswordService` của auth). */
export abstract class PasswordHasher {
  abstract hash(rawPassword: string): Promise<string>;
}
