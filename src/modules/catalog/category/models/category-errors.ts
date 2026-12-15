import { ConflictError } from '#src/common/errors/business-errors.js';

/** Adapter ném khi unique constraint `slug` bị vi phạm; service đổi sang message theo tên Danh mục. */
export class CategorySlugConflictError extends ConflictError {
  constructor() {
    super('Category slug already exists');
  }
}
