import { describe, expect, it, vi } from 'vitest';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { SuitComponentState } from '#src/modules/catalog/product/models/product-offering.rules.js';
import type { Product } from '#src/modules/catalog/product/models/product.model.js';
import type { SuitCandidate } from '#src/modules/catalog/product/models/suit.rules.js';
import { AdminSuitService } from '#src/modules/catalog/product/services/admin-suit.service.js';
import { ProductPublishStateService } from '#src/modules/catalog/product/services/product-publish-state.service.js';
import type { ProductRepository } from '#src/modules/catalog/product/services/contracts/product.repository.js';
import type { SuitComponentRepository } from '#src/modules/catalog/product/services/contracts/suit-component.repository.js';

const product = (over: Partial<Product>): Product => ({
  id: 'suit',
  categoryId: 'c',
  name: 'Suit',
  slug: 'suit',
  description: null,
  weightGrams: null,
  gender: 'MEN',
  garmentType: 'SUIT',
  fit: null,
  status: 'DRAFT',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  publishedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});
const sellable = (garmentType: 'JACKET' | 'TROUSERS'): SuitComponentState => ({
  garmentType,
  status: 'ACTIVE',
  readyToWearEnabled: true,
  weightGrams: 900,
  fit: 'SLIM',
  activeVariants: 1,
});

function setup(products: Product[], options: { candidates?: SuitCandidate[]; components?: SuitComponentState[]; visibleFabrics?: number } = {}) {
  const calls: string[] = [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const repo = {
    findById: vi.fn(async (id: string, lock?: { lockForUpdate?: boolean }) => {
      if (lock?.lockForUpdate) calls.push(`lock ${id}`);
      return byId.get(id) ?? null;
    }),
    publishCounts: vi.fn(async () => ({ activeVariants: 0, visibleFabrics: options.visibleFabrics ?? 0, suitComponents: options.components ?? [] })),
  };
  const suits = {
    lockCandidatesForShare: vi.fn(async (ids: string[]) => {
      calls.push(`share ${ids.join(',')}`);
      return options.candidates ?? [];
    }),
    replace: vi.fn(async () => undefined),
    listLinks: vi.fn(async () => []),
    lockActiveReadyToWearSuitsUsing: vi.fn(async () => products.filter((p) => p.garmentType === 'SUIT').map((p) => p.id)),
  };
  const runner = { run: (work: () => Promise<unknown>) => work() } as unknown as TransactionRunner;
  const productRepo = repo as unknown as ProductRepository;
  const service = new AdminSuitService(productRepo, suits as unknown as SuitComponentRepository, runner, new ProductPublishStateService(productRepo));
  return { service, suits, calls };
}

describe('AdminSuitService', () => {
  describe('setComponents', () => {
    it('BR-CAT-28.2: a draft suit saves an incomplete list; components are locked before the suit [TC-SUIT-004]', async () => {
      const { service, suits, calls } = setup([product({})], { candidates: [{ id: 'j', garmentType: 'JACKET', gender: 'MEN' }] });
      await service.setComponents('suit', ['j', 'j']);
      expect(suits.replace).toHaveBeenCalledWith('suit', [{ garmentType: 'JACKET', productId: 'j' }]);
      expect(calls).toEqual(['share j', 'lock suit']);
    });

    it('an unknown suit is 404 [TC-SUIT-002]', async () => {
      await expect(setup([]).service.setComponents('suit', [])).rejects.toThrow(NotFoundError);
    });

    it('BR-CAT-20.5: removing the trousers of an ACTIVE ready-to-wear-only suit is 400 [TC-SUIT-005]', async () => {
      const { service } = setup([product({ status: 'ACTIVE' })], {
        candidates: [{ id: 'j', garmentType: 'JACKET', gender: 'MEN' }],
        components: [sellable('JACKET')],
      });
      await expect(service.setComponents('suit', ['j'])).rejects.toThrow(/a linked TROUSERS/);
    });
  });

  describe('assertSuitsStillPublishable', () => {
    it('BR-CAT-20.5: a component change that leaves an ACTIVE suit without a valid offering is 400 [TC-SUIT-005]', async () => {
      const { service } = setup([product({ status: 'ACTIVE' })], {
        components: [sellable('JACKET'), { ...sellable('TROUSERS'), status: 'ARCHIVED' }],
      });
      await expect(service.assertSuitsStillPublishable('trousers')).rejects.toThrow(InvalidInputError);
    });

    it('BR-CAT-20.5: allowed when the suit keeps a valid bespoke [TC-SUIT-005]', async () => {
      const { service } = setup([product({ status: 'ACTIVE', bespokeEnabled: true, bespokePriceFrom: 1n })], {
        components: [sellable('JACKET')],
        visibleFabrics: 1,
      });
      await expect(service.assertSuitsStillPublishable('trousers')).resolves.toBeUndefined();
    });
  });
});
