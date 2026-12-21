/**
 * Họ tên người thực hiện trong sổ biến động (ADR 0035). Adapter là `UserProfileService` (`user-profile` sở hữu
 * cột họ tên, ADR 0023), ghép ở `src/composition/inventory-directories.module.ts`.
 */
export abstract class ActorDirectory {
  /** Họ tên theo id Tài khoản; id không tồn tại không có khoá, Tài khoản chưa có họ tên có giá trị `null`. */
  abstract fullNamesOf(userIds: string[]): Promise<Map<string, string | null>>;
}
