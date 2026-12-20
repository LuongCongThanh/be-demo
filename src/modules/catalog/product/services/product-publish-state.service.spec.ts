import { describe, expect, it, vi } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import type { ProductRepository, PublishCounts } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';

const product: Product = {
  id: 'p1',
  categoryId: 'c1',
  name: 'Shirt',
  slug: 'shirt',
  description: null,
  weightGrams: 300,
  gender: 'MEN',
  garmentType: null,
  fit: null,
  status: 'ACTIVE',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  publishedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function serviceWith(counts: Partial<PublishCounts>) {
  const publishCounts = vi.fn().mockResolvedValue({ activeVariants: 0, visibleFabrics: 0, suitComponents: [], ...counts });
  return { service: new ProductPublishStateService({ publishCounts } as unknown as ProductRepository), publishCounts };
}

describe('ProductPublishStateService', () => {
  it('BR-CAT-20.4: an ACTIVE product with a valid offering passes, counted from the repository [TC-LAYER-003]', async () => {
    const { service, publishCounts } = serviceWith({ activeVariants: 1 });

    expect(await service.isPublishable(product)).toBe(true);
    await expect(service.assertPublishable(product)).resolves.toBeUndefined();
    expect(publishCounts).toHaveBeenCalledWith(product);
  });

  it('BR-CAT-20.4: an ACTIVE product without a valid offering fails with the old message [TC-LAYER-003]', async () => {
    const { service } = serviceWith({ activeVariants: 0 });

    expect(await service.isPublishable(product)).toBe(false);
    await expect(service.assertPublishable(product)).rejects.toThrow(InvalidInputError);
    await expect(service.assertPublishable(product)).rejects.toThrow(
      'An ACTIVE product needs at least one valid offering: ready-to-wear needs at least one active variant; bespoke is off',
    );
  });

  it('BR-CAT-28: a product that is not ACTIVE is not checked and nothing is counted [TC-LAYER-003]', async () => {
    const { service, publishCounts } = serviceWith({ activeVariants: 0 });
    const draft = { ...product, status: 'DRAFT' as const };

    expect(await service.isPublishable(draft)).toBe(true);
    await expect(service.assertPublishable(draft)).resolves.toBeUndefined();
    expect(publishCounts).not.toHaveBeenCalled();
  });
});
