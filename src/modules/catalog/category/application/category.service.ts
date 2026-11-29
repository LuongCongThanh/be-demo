import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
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
}
