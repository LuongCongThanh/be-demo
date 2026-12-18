import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { Prisma } from '#src/generated/prisma/client.js';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  ProductImageRepository,
  type NewProductImage,
  type ProductImageChanges,
} from '#src/modules/catalog/product/services/contracts/product-image.repository.js';
import type { ProductImage } from '#src/modules/catalog/product/models/product.model.js';

@Injectable()
export class PrismaProductImageRepository extends ProductImageRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async productExists(productId: string): Promise<boolean> {
    const product = await this.txHost.tx.product.findUnique({ where: { id: productId }, select: { id: true } });
    return product !== null;
  }

  findOne(productId: string, imageId: string): Promise<ProductImage | null> {
    return this.txHost.tx.productImage.findFirst({ where: { id: imageId, productId } });
  }

  countByProduct(productId: string): Promise<number> {
    return this.txHost.tx.productImage.count({ where: { productId } });
  }

  async demotePrimary(productId: string, colorId: string | null): Promise<void> {
    await this.txHost.tx.productImage.updateMany({
      where: { productId, colorId, isPrimary: true },
      data: { isPrimary: false },
    });
  }

  create(input: NewProductImage): Promise<ProductImage> {
    return primaryRace(() => this.txHost.tx.productImage.create({ data: input }));
  }

  update(imageId: string, changes: ProductImageChanges): Promise<ProductImage> {
    return primaryRace(() => this.txHost.tx.productImage.update({ where: { id: imageId }, data: changes }));
  }

  async delete(productId: string, imageId: string): Promise<number> {
    const { count } = await this.txHost.tx.productImage.deleteMany({ where: { id: imageId, productId } });
    return count;
  }
}

/**
 * Hai request cùng đặt primary cho một màu: cả hai demote xong rồi cùng
 * insert/update, request thua chạm partial unique index (P2002) → 409.
 */
async function primaryRace<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('Another primary image was set for this color (or the shared images) at the same time — retry');
    }
    throw err;
  }
}
