import type { Category } from '#src/modules/catalog/category/models/category.model.js';

/** `audit_logs.entity_type` của Danh mục và Ngôn ngữ Danh mục (ticket 89). */
export const CATEGORY_AUDIT_ENTITY = 'category';
export const CATEGORY_LANGUAGE_AUDIT_ENTITY = 'category-language';

/** Trường Danh mục ghi vào `before`/`after`: nội dung Admin sửa được, không gồm cột kỹ thuật (revision, lease). */
export const CATEGORY_AUDIT_FIELDS = [
  'parentId',
  'name',
  'slug',
  'description',
  'nameEn',
  'sortOrder',
  'isVisible',
  'thumbnailStorageKey',
  'bannerStorageKey',
] as const satisfies readonly (keyof Category)[];
