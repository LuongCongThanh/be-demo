import { Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { CategoryRepository } from '#src/modules/catalog/category/application/ports/category.repository.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/domain/models/category.model.js';
import { buildVisibleTree, isEffectivelyVisible } from '#src/modules/catalog/category/domain/tree/category-tree.js';
import type { CategoryTreeNode } from '#src/modules/catalog/category/domain/tree/category-tree.js';

@Injectable()
export class CategoryService {
  constructor(private readonly repository: CategoryRepository) {}

  async tree(): Promise<CategoryTreeNode<CategoryWithTranslations>[]> {
    return buildVisibleTree(await this.repository.findAllCategoriesWithTranslations());
  }

  async findVisible(id: string): Promise<CategoryWithTranslations> {
    const all = await this.repository.findAllCategoriesWithTranslations();
    const byId = new Map(all.map((c) => [c.id, c]));
    if (!isEffectivelyVisible(id, byId)) {
      throw new NotFoundError(`Category #${id} not found`);
    }
    const category = byId.get(id);
    if (!category) throw new NotFoundError(`Category #${id} not found`);
    return category;
  }

  /**
   * Chỉ gọi trong `TransactionRunner.run()` (ADR 0033): lấy khoá cây rồi kiểm Danh mục lá, để gán Sản phẩm
   * và thêm Danh mục con không cùng qua kiểm tra. Lá ẩn (kể cả dưới tổ tiên ẩn) vẫn hợp lệ.
   */
  async lockLeafForAssignment(id: string): Promise<void> {
    await this.repository.acquireCategoryTreeWriteLock();
    if (!(await this.repository.findCategoryId(id))) {
      throw new NotFoundError(`Category #${id} not found`);
    }
    if ((await this.repository.countChildCategories(id)) > 0) {
      throw new InvalidInputError('Product must be assigned to a leaf category');
    }
  }
}
