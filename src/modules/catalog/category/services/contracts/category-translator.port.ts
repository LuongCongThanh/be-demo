/** Dịch máy tên Danh mục từ tiếng Việt (I/O riêng của Category). */
export abstract class CategoryTranslator {
  abstract readonly enabled: boolean;
  abstract translate(name: string, targetLocale?: string): Promise<string>;
}
