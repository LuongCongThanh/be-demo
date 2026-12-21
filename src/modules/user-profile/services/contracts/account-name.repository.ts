/** Đọc họ tên (cột hồ sơ của `users`, ADR 0023) cho module khác. */
export abstract class AccountNameRepository {
  /** Họ tên theo id Tài khoản; id không tồn tại không có khoá, chưa có họ tên thì `null`. */
  abstract fullNamesOf(userIds: string[]): Promise<Map<string, string | null>>;
}
