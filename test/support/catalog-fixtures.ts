import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { Fit, GarmentType, Gender, ProductStatus } from '#src/generated/prisma/enums.js';

export interface CatalogVariantOptions {
  price?: number;
  stock?: number;
  sizeId?: string;
  colorId?: string;
}

export interface ActiveProductOptions {
  /**
   * Đi qua API như Admin: thêm 3 ảnh chung và một Biến thể có tồn trước khi đặt `ACTIVE`, nên Sản phẩm đạt BR-CAT-20 và BR-CAT-29.
   * Mặc định `false`: ghi thẳng `ACTIVE` qua Prisma như `productRecord`, không ảnh, không Biến thể (test đăng bán tự dựng điều kiện).
   */
  publishable?: boolean;
}

export interface SizeFixtureOptions {
  isHidden?: boolean;
  sortOrder?: number;
}

export interface FabricFixtureOptions {
  colorId?: string;
  isHidden?: boolean;
  season?: 'SPRING_SUMMER' | 'AUTUMN_WINTER' | 'ALL_SEASON';
  pattern?: 'SOLID' | 'STRIPE' | 'CHECK' | 'HERRINGBONE' | 'OTHER';
}

export interface ProductRecordOptions {
  categoryId?: string;
  garmentType?: GarmentType | null;
  fit?: Fit | null;
  gender?: Gender;
  status?: ProductStatus;
}

export interface GarmentFixtureOptions {
  gender?: Gender;
  /** Mặc định `ACTIVE`: 3 ảnh, một Biến thể có tồn, Phom, cân nặng, rồi đăng bán qua API. `DRAFT`: chỉ tạo bản Nháp. */
  status?: 'ACTIVE' | 'DRAFT';
  /** Bật thêm May đo hợp lệ (Giá từ + một Vải đang hiện) trước khi đăng bán. */
  bespoke?: boolean;
  variant?: CatalogVariantOptions;
}

export interface SuitFixtureOptions {
  gender?: Gender;
  readyToWear?: boolean;
  /** Giá từ của May đo; có thì bật May đo. */
  bespokePriceFrom?: number;
}

export interface CategoryFixtureOptions {
  /** Phần sau `prefix` trong tên; mặc định `category`. */
  label?: string;
  parentId?: string | null;
  isVisible?: boolean;
}

/** Một Danh mục qua Prisma, tên bắt đầu bằng `prefix`, slug duy nhất. */
export function createCategoryFixture(prisma: PrismaService, prefix: string, options: CategoryFixtureOptions = {}) {
  return prisma.category.create({
    data: {
      name: `${prefix} ${options.label ?? 'category'}`,
      slug: `${prefix.toLowerCase()}-${randomUUID()}`,
      parentId: options.parentId ?? null,
      isVisible: options.isVisible ?? true,
    },
  });
}

/** Xoá mọi Danh mục có tên bắt đầu bằng `prefix`, lá trước vì FK `parent_id` RESTRICT; cây sâu tối đa `maxDepth` tầng. */
export async function deleteCategoriesByNamePrefix(prisma: PrismaService, prefix: string, maxDepth = 5): Promise<void> {
  for (let i = 0; i < maxDepth; i++) {
    const { count } = await prisma.category.deleteMany({ where: { name: { startsWith: prefix }, children: { none: {} } } });
    if (count === 0) return;
  }
}

/**
 * Danh mục, size, màu, Vải (Prisma, mã duy nhất) và Sản phẩm `ACTIVE` kèm Biến thể (qua API admin), có đặt tồn kho.
 * Nhớ mọi id đã tạo; `cleanup()` xoá theo thứ tự khoá ngoại. Đơn, quote, giỏ do spec tự dọn trước.
 */
export class CatalogFixtures {
  readonly productIds: string[] = [];
  readonly variantIds: string[] = [];
  private readonly categoryIds: string[] = [];
  private readonly sizeIds: string[] = [];
  private readonly colorIds: string[] = [];
  private readonly fabricIds: string[] = [];

  constructor(
    private readonly app: INestApplication,
    private readonly prisma: PrismaService,
    private readonly adminToken: string,
    private readonly prefix: string,
  ) {}

  private code(kind: string): string {
    return `${this.prefix}${kind}${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private admin(method: 'post' | 'patch' | 'put', path: string) {
    return request(this.app.getHttpServer())[method](`/api/v1/admin${path}`).set('Authorization', `Bearer ${this.adminToken}`);
  }

  async category(): Promise<string> {
    const category = await createCategoryFixture(this.prisma, this.prefix);
    this.categoryIds.push(category.id);
    return category.id;
  }

  async size(options: SizeFixtureOptions = {}): Promise<string> {
    const size = await this.prisma.size.create({
      data: { code: this.code('S'), name: `${this.prefix} size`, isHidden: options.isHidden ?? false, sortOrder: options.sortOrder ?? 0 },
    });
    this.sizeIds.push(size.id);
    return size.id;
  }

  /** Sản phẩm ghi thẳng qua Prisma (không qua luật của API), mặc định `ACTIVE`, `UNISEX`, không Loại trang phục, trong một danh mục mới. */
  async productRecord(options: ProductRecordOptions = {}): Promise<string> {
    const { categoryId, ...fields } = options;
    const name = `${this.prefix} ${randomUUID()}`;
    const product = await this.prisma.product.create({
      data: {
        name,
        slug: name.toLowerCase().replace(/\s+/g, '-'),
        categoryId: categoryId ?? (await this.category()),
        weightGrams: 250,
        gender: 'UNISEX',
        status: 'ACTIVE',
        ...fields,
      },
    });
    this.productIds.push(product.id);
    return product.id;
  }

  async color(): Promise<string> {
    const color = await this.prisma.color.create({
      data: { code: this.code('C'), name: `${this.prefix} color`, hex: '#123456' },
    });
    this.colorIds.push(color.id);
    return color.id;
  }

  /** Vải ghi thẳng qua Prisma (len Super 110, 260 g/m), mặc định hiện, màu mới; trả id. */
  async fabric(options: FabricFixtureOptions = {}): Promise<string> {
    const fabric = await this.prisma.fabric.create({
      data: {
        code: this.code('F'),
        name: `${this.prefix} fabric`,
        composition: '100% len',
        superGrade: 110,
        weightGramsPerMeter: 260,
        pattern: options.pattern ?? 'SOLID',
        season: options.season ?? 'ALL_SEASON',
        source: 'IN_STORE',
        colorId: options.colorId ?? (await this.color()),
        isHidden: options.isHidden ?? false,
      },
    });
    this.fabricIds.push(fabric.id);
    return fabric.id;
  }

  /** Một Vải đang hiện mới, gắn vào danh sách Vải của Sản phẩm (BR-CAT-20.3: May đo hợp lệ cần nó). Trả id Vải. */
  async listFabric(productId: string): Promise<string> {
    const fabricId = await this.fabric();
    await this.prisma.productFabric.create({ data: { productId, fabricId } });
    return fabricId;
  }

  /** Ghi nhớ một Vải spec tạo qua API để `cleanup()` xoá. */
  trackFabric(fabricId: string): void {
    this.fabricIds.push(fabricId);
  }

  /** `count` ảnh chung (không màu) của Sản phẩm, ghi thẳng qua Prisma; ảnh đầu là ảnh chính. Trả id ảnh. */
  async productImages(productId: string, count = 3): Promise<string[]> {
    const rows = Array.from({ length: count }, (_, index) => ({
      productId,
      storageKey: `products/${productId}/${randomUUID()}`,
      sortOrder: index,
      isPrimary: index === 0,
    }));
    await this.prisma.productImage.createMany({ data: rows });
    return (await this.prisma.productImage.findMany({ where: { productId }, orderBy: { sortOrder: 'asc' }, select: { id: true } })).map((r) => r.id);
  }

  /** Sản phẩm `DRAFT` (cân nặng 250, Hàng có sẵn bật) trong một danh mục mới (hoặc `categoryId` cho sẵn). */
  async draftProduct(categoryId?: string): Promise<string> {
    const res = await this.admin('post', '/products')
      .send({
        name: `${this.prefix} ${randomUUID()}`,
        categoryId: categoryId ?? (await this.category()),
        weightGrams: 250,
        gender: 'UNISEX',
      })
      .expect(201);
    const productId = res.body.id as string;
    this.productIds.push(productId);
    return productId;
  }

  /** Sản phẩm `ACTIVE` trong một danh mục mới (hoặc `categoryId` cho sẵn); xem `ActiveProductOptions`. */
  async activeProduct(categoryId?: string, options: ActiveProductOptions = {}): Promise<string> {
    const productId = await this.draftProduct(categoryId);
    if (options.publishable) {
      await this.productImages(productId);
      await this.variant(productId);
      await this.admin('patch', `/products/${productId}`).send({ status: 'ACTIVE' }).expect(200);
    } else {
      await this.prisma.product.update({ where: { id: productId }, data: { status: 'ACTIVE', publishedAt: new Date() } });
    }
    return productId;
  }

  /** Một Biến thể trên Sản phẩm cho sẵn, đặt tồn kho `stock` (mặc định 5). */
  async variant(productId: string, options: CatalogVariantOptions = {}): Promise<string> {
    const res = await this.admin('post', `/products/${productId}/variants`)
      .send({
        sku: this.code('-'),
        sizeId: options.sizeId ?? (await this.size()),
        colorId: options.colorId ?? (await this.color()),
        price: options.price ?? 150_000,
      })
      .expect(201);
    const variantId = res.body.id as string;
    this.variantIds.push(variantId);
    await this.prisma.inventory.update({ where: { variantId }, data: { quantity: options.stock ?? 5 } });
    return variantId;
  }

  /**
   * Món (Áo vest, Quần âu, Gile…) đi qua API như Admin; xem `GarmentFixtureOptions`. Trả id Sản phẩm và id Biến thể
   * (`null` khi Nháp).
   */
  async garment(garmentType: GarmentType, options: GarmentFixtureOptions = {}): Promise<{ productId: string; variantId: string | null }> {
    const res = await this.admin('post', '/products')
      .send({
        name: `${this.prefix} ${garmentType} ${randomUUID()}`,
        categoryId: await this.category(),
        weightGrams: 900,
        gender: options.gender ?? 'MEN',
        garmentType,
        fit: 'SLIM',
        ...(options.bespoke && { bespoke: { enabled: true, priceFrom: 2_000_000 } }),
      })
      .expect(201);
    const productId = res.body.id as string;
    this.productIds.push(productId);
    if (options.status === 'DRAFT') return { productId, variantId: null };
    if (options.bespoke) await this.listFabric(productId);
    await this.productImages(productId);
    const variantId = await this.variant(productId, options.variant);
    await this.admin('patch', `/products/${productId}`).send({ status: 'ACTIVE' }).expect(200);
    return { productId, variantId };
  }

  /** Bộ vest Nháp qua API, không cân nặng, không Phom; Hàng có sẵn bật mặc định. */
  async suit(options: SuitFixtureOptions = {}): Promise<string> {
    const res = await this.admin('post', '/products')
      .send({
        name: `${this.prefix} SUIT ${randomUUID()}`,
        categoryId: await this.category(),
        gender: options.gender ?? 'MEN',
        garmentType: 'SUIT',
        readyToWear: { enabled: options.readyToWear ?? true },
        ...(options.bespokePriceFrom !== undefined && { bespoke: { enabled: true, priceFrom: options.bespokePriceFrom } }),
      })
      .expect(201);
    this.productIds.push(res.body.id as string);
    return res.body.id as string;
  }

  /** Thay danh sách món của Bộ vest; trả request để spec tự `expect`. */
  linkSuit(suitId: string, productIds: string[]) {
    return this.admin('put', `/products/${suitId}/suit-components`).send({ productIds });
  }

  async cleanup(): Promise<void> {
    const variantId = { in: this.variantIds };
    await this.prisma.inventoryMovement.deleteMany({ where: { variantId } });
    await this.prisma.inventoryStockCount.deleteMany({ where: { variantId } });
    await this.prisma.salePrice.deleteMany({ where: { variantId } });
    await this.prisma.inventory.deleteMany({ where: { variantId } });
    await this.prisma.productVariant.deleteMany({ where: { id: variantId } });
    await this.prisma.productFabric.deleteMany({ where: { OR: [{ productId: { in: this.productIds } }, { fabricId: { in: this.fabricIds } }] } });
    await this.prisma.productImage.deleteMany({ where: { productId: { in: this.productIds } } });
    await this.prisma.suitComponent.deleteMany({ where: { OR: [{ suitId: { in: this.productIds } }, { componentId: { in: this.productIds } }] } });
    await this.prisma.product.deleteMany({ where: { id: { in: this.productIds } } });
    await this.prisma.sizeChartValue.deleteMany({ where: { sizeId: { in: this.sizeIds } } });
    await this.prisma.size.deleteMany({ where: { id: { in: this.sizeIds } } });
    await this.prisma.fabric.deleteMany({ where: { id: { in: this.fabricIds } } });
    await this.prisma.color.deleteMany({ where: { id: { in: this.colorIds } } });
    await this.prisma.category.deleteMany({ where: { id: { in: this.categoryIds } } });
  }
}
