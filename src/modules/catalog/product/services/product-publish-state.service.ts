import { Injectable } from '@nestjs/common';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import { assertPublishable, isPublishable } from '#src/modules/catalog/product/models/product-offering.rules.js';
import { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';

@Injectable()
export class ProductPublishStateService {
  constructor(private readonly products: ProductRepository) {}

  async isPublishable(product: Product): Promise<boolean> {
    const activeVariants = product.readyToWearEnabled ? await this.products.countActiveVariants(product.id) : 0;
    return isPublishable({ ...product, activeVariants });
  }

  async assertPublishable(product: Product): Promise<void> {
    const activeVariants = product.readyToWearEnabled ? await this.products.countActiveVariants(product.id) : 0;
    assertPublishable({ ...product, activeVariants });
  }
}
