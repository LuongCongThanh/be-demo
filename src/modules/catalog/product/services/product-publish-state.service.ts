import { Injectable } from '@nestjs/common';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import { assertPublishable, isPublishable, type PublishState } from '#src/modules/catalog/product/models/product-offering.rules.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';

/**
 * BR-CAT-20.4/20.5: kiểm Sản phẩm `ACTIVE` còn một Phương thức bán hợp lệ, từ số đếm của `publishCounts` (khoá `FOR SHARE`
 * Vải nằm trong adapter). Sản phẩm không `ACTIVE` không bị kiểm và không đếm (BR-CAT-28).
 */
@Injectable()
export class ProductPublishStateService {
  constructor(private readonly products: ProductRepository) {}

  async isPublishable(product: Product): Promise<boolean> {
    if (product.status !== 'ACTIVE') return true;
    return isPublishable(await this.stateOf(product));
  }

  async assertPublishable(product: Product): Promise<void> {
    if (product.status !== 'ACTIVE') return;
    assertPublishable(await this.stateOf(product));
  }

  private async stateOf(product: Product): Promise<PublishState> {
    return { ...product, ...(await this.products.publishCounts(product)) };
  }
}
