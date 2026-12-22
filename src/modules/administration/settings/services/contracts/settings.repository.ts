/** Một dòng `settings` như đã lưu; `value` là jsonb nên service kiểm kiểu khi đọc. */
export interface StoredSetting {
  key: string;
  value: unknown;
  updatedAt: Date;
  updatedBy: string | null;
}

/** Persistence Port của bảng `settings` (11-database §4.12). */
export abstract class SettingsRepository {
  abstract findAll(): Promise<StoredSetting[]>;
  /**
   * Gọi trong giao dịch. Khoá dòng của key tới hết giao dịch; chưa có dòng thì tạo trước với giá trị mặc định, nên
   * hai lần sửa đồng thời cùng chờ một khoá và lần sau đọc đúng giá trị lần trước đã ghi.
   */
  abstract lockOrCreate(key: string, defaultValue: number): Promise<StoredSetting>;
  abstract update(key: string, value: number, updatedBy: string): Promise<StoredSetting>;
}
