import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '#src/generated/prisma/client.js';
import { imageKeys, productTestServices } from '#src/modules/catalog/product/testing/product-test-services.js';

const product = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  categoryId: 'cat',
  name: 'Ao',
  slug: 'ao',
  status: 'DRAFT',
  publishedAt: null,
  weightGrams: 250,
  garmentType: null,
  fit: null,
  gender: 'MEN',
  readyToWearEnabled: true,
  bespokeEnabled: false,
  bespokePriceFrom: null,
  ...over,
});
const variantRow = {
  id: 'v1',
  productId: 'p1',
  sizeId: 's1',
  colorId: 'c1',
  sku: 'AO-M',
  price: 100000n,
  status: 'ACTIVE',
  size: { id: 's1', code: 'M', name: 'M' },
  color: { id: 'c1', code: 'WHT', name: 'Trắng', hex: '#FFFFFF' },
};

function setup() {
  // Giá bán đổi trong transaction có khoá dòng (BR-PRC-05): tx dùng chung update/salePrice với prisma.
  const tx = {
    productVariant: {
      create: vi.fn(),
      findFirst: (...args: unknown[]) => prisma.productVariant.findFirst(...(args as [never])),
      update: (...args: unknown[]) => prisma.productVariant.update(...(args as [never])),
      count: (...args: unknown[]) => prisma.productVariant.count(...(args as [never])),
      // Đổi trạng thái không đổi gì vẫn chạy trong giao dịch để ghi audit (ticket 89).
      findUniqueOrThrow: (...args: unknown[]) => prisma.productVariant.findUniqueOrThrow(...(args as [never])),
    },
    inventory: { create: vi.fn() },
    // Giao dịch đọc/ghi Sản phẩm và đếm Biến thể, ảnh qua cùng mock với prisma.
    product: {
      findUnique: (...args: unknown[]) => prisma.product.findUnique(...(args as [never])),
      update: (...args: unknown[]) => prisma.product.update(...(args as [never])),
    },
    productImage: { findMany: (...args: unknown[]) => prisma.productImage.findMany(...(args as [never])) },
    productFabric: { count: (...args: unknown[]) => prisma.productFabric.count(...(args as [never])) },
    salePrice: { findFirst: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  const prisma = {
    product: {
      findUnique: vi.fn(),
      update: vi.fn((a: { data: Record<string, unknown> }) => ({ ...product(), ...a.data })),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    productVariant: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), findUniqueOrThrow: vi.fn(), count: vi.fn().mockResolvedValue(1) },
    // BR-CAT-20.3 (ticket 81): May đo hợp lệ cần một Vải đang hiện trong danh sách.
    productFabric: { count: vi.fn().mockResolvedValue(1) },
    productImage: { findMany: vi.fn().mockResolvedValue(imageKeys(3)) },
    inventory: { findMany: vi.fn().mockResolvedValue([]) },
    salePrice: { findFirst: vi.fn().mockResolvedValue(null) },
    size: { findUnique: vi.fn() },
    color: { findUnique: vi.fn() },
    category: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return {
    prisma,
    tx,
    ...productTestServices(prisma),
  };
}

describe('AdminProductService — lifecycle (BR-CAT-07, BR-CAT-09)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
  });

  it('publishing a DRAFT sets publishedAt the first time', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product());
    await h.admin.update('p1', { status: 'ACTIVE' });

    const data = h.prisma.product.update.mock.calls[0][0].data;
    expect(data.status).toBe('ACTIVE');
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it('re-activating keeps the first publishedAt', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product({ status: 'ARCHIVED', publishedAt: new Date(1) }));
    await h.admin.unarchive('p1');

    expect(h.prisma.product.update.mock.calls[0][0].data).toEqual({ status: 'ACTIVE' });
  });

  it('ADR 0005 (ticket 89 AC02): unarchive records one product.unarchive row with the status change', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product({ status: 'ARCHIVED', publishedAt: new Date(1) }));
    h.prisma.product.update.mockResolvedValue(product({ status: 'ACTIVE', publishedAt: new Date(1) }));

    await h.admin.unarchive('p1');

    expect(h.audit.entries).toEqual([
      expect.objectContaining({
        action: 'product.unarchive',
        entityType: 'product',
        entityId: 'p1',
        before: { status: 'ARCHIVED' },
        after: { status: 'ACTIVE' },
      }),
    ]);
  });

  it.each(['ACTIVE', 'ARCHIVED'])('moving %s back to DRAFT is a 400', async (status) => {
    h.prisma.product.findUnique.mockResolvedValue(product({ status }));
    await expect(h.admin.update('p1', { status: 'DRAFT' })).rejects.toThrow(InvalidInputError);
  });

  it('BR-CAT-20.5: a status change locks the products row FOR UPDATE before it reads and checks it [TC-LAYER-005]', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product({ status: 'ACTIVE' }));
    await h.admin.archive('p1');

    const [sql] = h.tx.$queryRaw.mock.calls[0] as [TemplateStringsArray];
    expect(sql.join('?')).toContain('FROM products WHERE id = ?::uuid FOR UPDATE');
    expect(h.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(h.prisma.product.findUnique.mock.invocationCallOrder[0]!);
  });

  it('archive is idempotent: an ARCHIVED product is returned untouched', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product({ status: 'ARCHIVED' }));
    await h.admin.archive('p1');
    expect(h.prisma.product.update).not.toHaveBeenCalled();
  });

  it('a DRAFT can be archived without being published', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product());
    await h.admin.archive('p1');
    expect(h.prisma.product.update.mock.calls[0][0].data).toEqual({ status: 'ARCHIVED' });
  });

  it('unarchiving a DRAFT is a 400', async () => {
    h.prisma.product.findUnique.mockResolvedValue(product());
    await expect(h.admin.unarchive('p1')).rejects.toThrow(InvalidInputError);
  });

  it('archive of a missing product is a 404', async () => {
    h.prisma.product.findUnique.mockResolvedValue(null);
    await expect(h.admin.archive('p1')).rejects.toThrow(NotFoundError);
  });

  it('findAll filters by status and category', async () => {
    h.prisma.product.findMany.mockResolvedValue([]);
    h.prisma.product.count.mockResolvedValue(0);
    await h.admin.findAll({ page: 1, limit: 20, status: 'DRAFT', categoryId: 'cat' });
    expect(h.prisma.product.findMany.mock.calls[0][0].where).toEqual({ categoryId: 'cat', status: 'DRAFT' });
  });

  it('BR-CAT-25.2: findOne returns every variant mapped with integer prices and the fabric list [TC-FAB-006]', async () => {
    h.prisma.product.findUnique.mockResolvedValue({
      ...product(),
      variants: [variantRow],
      images: [],
      fabrics: [{ fabricId: 'f1' }],
      suitComponents: [],
    });
    const result = await h.admin.findOne('p1');
    expect(result.variants[0].price).toBe(100000);
    expect(result.bespoke.fabricIds).toEqual(['f1']);
  });
});

describe('AdminProductService — variant rules (BR-CAT-02..04)', () => {
  let h: ReturnType<typeof setup>;
  const dto = { sku: 'AO-M', sizeId: 's1', colorId: 'c1', price: 100000 };

  beforeEach(() => {
    h = setup();
    h.prisma.product.findUnique.mockResolvedValue(product());
    h.prisma.size.findUnique.mockResolvedValue({ isHidden: false });
    h.prisma.color.findUnique.mockResolvedValue({ isHidden: false });
    h.prisma.productVariant.findUnique.mockResolvedValue(null);
  });

  it('creates the variant and its inventory row, returning an integer price', async () => {
    h.tx.productVariant.create.mockResolvedValue(variantRow);

    const result = await h.variants.createVariant('p1', dto);

    expect(h.tx.inventory.create).toHaveBeenCalledWith({ data: { variantId: 'v1', quantity: 0, reservedQuantity: 0 } });
    expect(result.price).toBe(100000);
  });

  it.each([
    ['size', 'size'],
    ['color', 'color'],
  ] as const)('rejects a hidden or unknown %s with 400', async (_label, model) => {
    h.prisma[model].findUnique.mockResolvedValueOnce({ isHidden: true });
    await expect(h.variants.createVariant('p1', dto)).rejects.toThrow(InvalidInputError);
    h.prisma[model].findUnique.mockResolvedValueOnce(null);
    await expect(h.variants.createVariant('p1', dto)).rejects.toThrow(InvalidInputError);
  });

  it('rejects a taken SKU or a duplicate size × color with 409 before writing', async () => {
    h.prisma.productVariant.findUnique.mockResolvedValueOnce({ id: 'x' }).mockResolvedValueOnce(null);
    await expect(h.variants.createVariant('p1', dto)).rejects.toThrow(/SKU/);

    h.prisma.productVariant.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'x' });
    await expect(h.variants.createVariant('p1', dto)).rejects.toThrow(/size and color/);
    expect(h.tx.productVariant.create).not.toHaveBeenCalled();
  });

  it.each([
    [['sku'], /SKU/],
    [['product_id', 'size_id', 'color_id'], /size and color/],
  ])('maps a racing P2002 on %j to 409', async (target, message) => {
    h.tx.productVariant.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x', meta: { target } }),
    );
    const call = h.variants.createVariant('p1', dto);
    await expect(call).rejects.toThrow(ConflictError);
    await expect(call).rejects.toThrow(message);
  });

  it('variant status changes are idempotent', async () => {
    h.prisma.productVariant.findFirst.mockResolvedValue({ ...variantRow, status: 'ARCHIVED' });
    h.prisma.productVariant.findUniqueOrThrow.mockResolvedValue({ ...variantRow, status: 'ARCHIVED' });

    await h.variants.setVariantStatus('p1', 'v1', 'ARCHIVED');
    expect(h.prisma.productVariant.update).not.toHaveBeenCalled();

    h.prisma.productVariant.update.mockResolvedValue(variantRow);
    await h.variants.setVariantStatus('p1', 'v1', 'ACTIVE');
    expect(h.prisma.productVariant.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'ACTIVE' } }));
  });

  it.each([
    ['ACTIVE product with no other active variant', { status: 'ACTIVE' }, 0, false],
    ['ACTIVE product with another active variant', { status: 'ACTIVE' }, 1, true],
    [
      'ACTIVE bespoke-only product with a valid price from',
      { status: 'ACTIVE', readyToWearEnabled: false, bespokeEnabled: true, bespokePriceFrom: 1n },
      0,
      true,
    ],
    ['DRAFT product', { status: 'DRAFT' }, 0, true],
  ])('BR-CAT-20.5: archiving a variant of an %s, allowed=%s [TC-OFFER-005]', async (_label, over, remaining, allowed) => {
    h.prisma.product.findUnique.mockResolvedValue(product(over));
    h.prisma.productVariant.findFirst.mockResolvedValue(variantRow);
    h.prisma.productVariant.update.mockResolvedValue({ ...variantRow, status: 'ARCHIVED' });
    h.prisma.productVariant.count.mockResolvedValue(remaining);

    const call = h.variants.setVariantStatus('p1', 'v1', 'ARCHIVED');
    if (allowed) await expect(call).resolves.toMatchObject({ status: 'ARCHIVED' });
    else await expect(call).rejects.toThrow(InvalidInputError);
  });

  it('updateVariant 404s for a variant of another product', async () => {
    h.prisma.productVariant.findFirst.mockResolvedValue(null);
    await expect(h.variants.updateVariant('p2', 'v1', { price: 1 })).rejects.toThrow(NotFoundError);
  });

  it('BR-PRC-05: a price change locks the product_variants row FOR UPDATE before it writes the price [TC-LAYER-005]', async () => {
    h.prisma.productVariant.findFirst.mockResolvedValue(variantRow);
    h.prisma.productVariant.update.mockResolvedValue({ ...variantRow, price: 120000n });

    await h.variants.updateVariant('p1', 'v1', { price: 120000 });

    const [sql] = h.tx.$queryRaw.mock.calls[0] as [TemplateStringsArray];
    expect(sql.join('?')).toContain('FROM product_variants WHERE id = ?::uuid FOR UPDATE');
    expect(h.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(h.prisma.productVariant.update.mock.invocationCallOrder[0]!);
  });

  it('updateVariant writes only price/status and returns an integer price', async () => {
    h.prisma.productVariant.findFirst.mockResolvedValue(variantRow);
    h.prisma.productVariant.update.mockResolvedValue({ ...variantRow, price: 120000n });

    const result = await h.variants.updateVariant('p1', 'v1', { price: 120000 });

    expect(h.prisma.productVariant.update.mock.calls[0][0].data).toEqual({ price: 120000 });
    expect(result.price).toBe(120000);
  });
});
