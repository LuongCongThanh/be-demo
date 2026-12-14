import { Module } from '@nestjs/common';
import { CategoryCoreModule } from '#src/modules/catalog/category/category-core.module.js';
import { AdminCategoryModule } from '#src/modules/catalog/category/admin/admin-category.module.js';
import { StorefrontCategoryModule } from '#src/modules/catalog/category/storefront/storefront-category.module.js';

@Module({
  imports: [CategoryCoreModule, AdminCategoryModule, StorefrontCategoryModule],
  // Product gán Sản phẩm qua `CategoryService.lockLeafForAssignment` (ADR 0033).
  exports: [CategoryCoreModule],
})
export class CategoryModule {}
