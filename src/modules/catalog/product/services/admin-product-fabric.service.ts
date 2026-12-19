import { Injectable } from '@nestjs/common';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { assertPublishable, isPublishable } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import { ProductFabricRepository } from '#src/modules/catalog/product/services/contracts/product-fabric.repository.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';

/**
 * Danh sách Vải của Sản phẩm May đo (BR-CAT-25.2, Q7–Q9). Thứ tự khoá: Sản phẩm rồi các Vải mới thêm (`FOR SHARE`);
 * lần ẩn Vải khoá Vải trước rồi tới Sản phẩm đang dùng nó, nên hai luồng không chờ vòng nhau.
 */
@Injectable()
export class AdminProductFabricService {
  constructor(
    private readonly products: ProductRepository,
    private readonly productFabrics: ProductFabricRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  /** Thay cả danh sách. Vải mới thêm phải tồn tại và đang hiện; Vải ẩn đã có giữ được (BR-CAT-24.3). */
  setFabrics(productId: string, fabricIds: string[]): Promise<string[]> {
    const wanted = [...new Set(fabricIds)];
    return this.transactionRunner.run(async () => {
      await this.products.lockProduct(productId);
      const product = await this.findProduct(productId);
      const current = new Set(await this.productFabrics.listFabricIds(productId));
      const added = wanted.filter((id) => !current.has(id));
      assertSelectable(added, await this.productFabrics.lockFabricsForShare(added));
      await this.productFabrics.replace(productId, wanted);
      // BR-CAT-20.5: gỡ Vải hiện cuối của Sản phẩm `ACTIVE` chỉ còn May đo bị từ chối; giao dịch hoàn tác lần ghi.
      if (product.status === 'ACTIVE') assertPublishable({ ...product, ...(await this.products.publishCounts(product)) });
      return this.productFabrics.listFabricIds(productId);
    });
  }

  /**
   * BR-CAT-20.5: gọi trong giao dịch, sau khi Vải đã được ghi ẩn. Từ chối khi một Sản phẩm `ACTIVE` dùng Vải đó mất
   * Phương thức bán hợp lệ cuối cùng.
   */
  async assertFabricHideAllowed(fabricId: string): Promise<void> {
    const losing: string[] = [];
    for (const productId of await this.productFabrics.lockActiveBespokeProductsListing(fabricId)) {
      const product = await this.products.findById(productId);
      if (product && !isPublishable({ ...product, ...(await this.products.publishCounts(product)) })) losing.push(productId);
    }
    if (losing.length > 0) {
      throw new InvalidInputError(
        `Hiding this fabric leaves ACTIVE products without a valid offering (bespoke needs at least one visible fabric): ${losing.join(', ')}`,
      );
    }
  }

  private async findProduct(productId: string): Promise<Product> {
    const product = await this.products.findById(productId);
    if (!product) throw new NotFoundError(`Product #${productId} not found`);
    return product;
  }
}

function assertSelectable(added: string[], found: { id: string; isHidden: boolean }[]): void {
  const byId = new Map(found.map((fabric) => [fabric.id, fabric]));
  const unknown = added.filter((id) => !byId.has(id));
  if (unknown.length > 0) throw new InvalidInputError(`Unknown fabric: ${unknown.join(', ')}`);
  const hidden = added.filter((id) => byId.get(id)?.isHidden);
  if (hidden.length > 0) throw new InvalidInputError(`A hidden fabric cannot be added to a product: ${hidden.join(', ')}`);
}
