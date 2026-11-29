import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { isUniqueViolation } from '#src/infrastructure/database/prisma-error.util.js';
import { ProductOptionRepository } from '#src/modules/catalog/product-option/application/ports/product-option.repository.js';
import type {
  Color,
  ColorChanges,
  NewColor,
  NewSize,
  Size,
  SizeChanges,
} from '#src/modules/catalog/product-option/domain/product-option.model.js';

const SIZE_FIELDS = { id: true, code: true, name: true, sortOrder: true, isHidden: true } as const;
const COLOR_FIELDS = { id: true, code: true, name: true, hex: true, isHidden: true } as const;

@Injectable()
export class PrismaProductOptionRepository extends ProductOptionRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  listSizes(includeHidden: boolean): Promise<Size[]> {
    return this.txHost.tx.size.findMany({
      where: includeHidden ? {} : { isHidden: false },
      select: SIZE_FIELDS,
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    });
  }

  findSize(id: string): Promise<Size | null> {
    return this.txHost.tx.size.findUnique({ where: { id }, select: SIZE_FIELDS });
  }

  createSize(input: NewSize): Promise<Size> {
    return uniqueCode(
      () => this.txHost.tx.size.create({ data: input, select: SIZE_FIELDS }),
      `Size code "${input.code}" already exists`,
    );
  }

  updateSize(id: string, changes: SizeChanges): Promise<Size> {
    return this.txHost.tx.size.update({ where: { id }, data: changes, select: SIZE_FIELDS });
  }

  listColors(includeHidden: boolean): Promise<Color[]> {
    return this.txHost.tx.color.findMany({
      where: includeHidden ? {} : { isHidden: false },
      select: COLOR_FIELDS,
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
    });
  }

  findColor(id: string): Promise<Color | null> {
    return this.txHost.tx.color.findUnique({ where: { id }, select: COLOR_FIELDS });
  }

  createColor(input: NewColor): Promise<Color> {
    return uniqueCode(
      () => this.txHost.tx.color.create({ data: input, select: COLOR_FIELDS }),
      `Color code "${input.code}" already exists`,
    );
  }

  updateColor(id: string, changes: ColorChanges): Promise<Color> {
    return this.txHost.tx.color.update({ where: { id }, data: changes, select: COLOR_FIELDS });
  }
}

/** Trùng `code` (P2002) thành `ConflictError` với message riêng; lỗi khác giữ nguyên. */
async function uniqueCode<T>(write: () => Promise<T>, message: string): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, 'code')) throw new ConflictError(message);
    throw error;
  }
}
