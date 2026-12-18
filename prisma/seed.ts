import 'dotenv/config';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import slugify from 'slugify';
import { ensureSingleAdminInTransaction, type AdminSeedResult } from './seed-admin.js';
import { ensureDefaultCategories, type DefaultCategorySlug } from './seed-categories.js';
import { withSeedLock } from './seed-lock.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  // Deliberate exception: this script runs standalone, outside the Nest DI
  // container (no ConfigService to inject), so it's allowed to read
  // process.env directly — the one exception to "config only via
  // ConfigService" in this codebase.
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !password) {
    throw new Error('Missing ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD in .env');
  }

  const passwordHash = await argon2.hash(password);
  const result = await withSeedLock(prisma, async (transaction) => {
    await transaction.categoryLanguage.createMany({
      data: [
        { locale: 'vi', name: 'Tieng Viet', enabled: true },
        { locale: 'en', name: 'English', enabled: true },
      ],
      skipDuplicates: true,
    });

    // Cách duy nhất tạo Admin (không có endpoint HTTP hay CLI). Ngoài production,
    // Admin khác email được chuyển sang email/mật khẩu bootstrap để mọi máy dev
    // dùng cùng một Admin (ADR 0031).
    const adminResult = await ensureSingleAdminInTransaction(transaction, {
      email,
      passwordHash,
      allowTakeover: process.env.NODE_ENV !== 'production',
    });
    // Luôn chạy dù admin đã tồn tại hay chưa — catalog tự idempotent qua
    // upsert riêng, không phụ thuộc vào nhánh admin ở trên.
    // Dữ liệu khởi tạo: cây Danh mục mặc định (BR-CAT-30), tách khỏi dữ liệu demo bên dưới.
    const categoryIds = await ensureDefaultCategories(transaction);
    const catalogCounts = await seedCatalog(transaction, categoryIds);
    return { adminResult, categoryCount: categoryIds.size, catalogCounts };
  });
  logAdminResult(result.adminResult, email);
  console.log(
    `Seeded ${result.categoryCount} default categories; sample catalog: ${result.catalogCounts.products} products, ${result.catalogCounts.variants} variants.`,
  );
}

function logAdminResult(adminResult: AdminSeedResult, email: string): void {
  switch (adminResult.status) {
    case 'skipped':
      console.warn(`Admin ${adminResult.existingEmail} already exists; production keeps it, so ${email} was not created.`);
      return;
    case 'renamed':
      console.log(`Moved admin ${adminResult.previousEmail} to ${adminResult.email} with the bootstrap password.`);
      return;
    case 'ensured':
      console.log(`Ensured admin ${adminResult.email}.`);
  }
}

// Dữ liệu demo: Sản phẩm mẫu để test tay qua Swagger/Postman, gắn vào các
// nhóm Danh mục mặc định. Idempotent bằng upsert theo slug/sku, giống cách
// seed admin ở trên — chạy lại script không tạo trùng.
async function seedCatalog(
  transaction: Prisma.TransactionClient,
  categoryIds: ReadonlyMap<DefaultCategorySlug, string>,
): Promise<{ products: number; variants: number }> {
  // Danh sách size/màu dùng chung (BR-CAT-11). FREESIZE cho sản phẩm không có size.
  const sizes = [
    { code: 'FREESIZE', name: 'Free size', sortOrder: 0 },
    { code: 'S', name: 'S', sortOrder: 10 },
    { code: 'M', name: 'M', sortOrder: 20 },
    { code: 'L', name: 'L', sortOrder: 30 },
    { code: '32', name: '32', sortOrder: 132 },
    { code: '41', name: '41', sortOrder: 241 },
    { code: '42', name: '42', sortOrder: 242 },
  ];
  const colors = [
    { code: 'BLK', name: 'Đen', hex: '#000000' },
    { code: 'WHT', name: 'Trắng', hex: '#FFFFFF' },
    { code: 'BLU', name: 'Xanh dương', hex: '#1E40AF' },
    { code: 'KHK', name: 'Kaki', hex: '#C3B091' },
    { code: 'BRN', name: 'Nâu', hex: '#6B4226' },
  ];
  const sizeIds = new Map<string, string>();
  const colorIds = new Map<string, string>();
  for (const size of sizes) {
    const row = await transaction.size.upsert({ where: { code: size.code }, update: {}, create: size });
    sizeIds.set(size.code, row.id);
  }
  for (const color of colors) {
    const row = await transaction.color.upsert({ where: { code: color.code }, update: {}, create: color });
    colorIds.set(color.code, row.id);
  }

  const catalog = [
    {
      categorySlug: 'ao',
      products: [
        {
          name: 'Classic Cotton T-Shirt',
          variants: [
            { sku: 'SHIRT-TSHIRT-BLK-M', color: 'BLK', size: 'M', price: 199000, quantity: 50 },
            { sku: 'SHIRT-TSHIRT-WHT-L', color: 'WHT', size: 'L', price: 199000, quantity: 30 },
          ],
        },
        {
          name: 'Slim Fit Dress Shirt',
          variants: [{ sku: 'SHIRT-DRESS-BLU-M', color: 'BLU', size: 'M', price: 450000, quantity: 20 }],
        },
        {
          name: 'Oversized Polo Shirt',
          variants: [
            { sku: 'SHIRT-POLO-WHT-S', color: 'WHT', size: 'S', price: 320000, quantity: 18 },
            { sku: 'SHIRT-POLO-WHT-M', color: 'WHT', size: 'M', price: 320000, quantity: 22 },
            { sku: 'SHIRT-POLO-BLK-L', color: 'BLK', size: 'L', price: 320000, quantity: 12 },
          ],
        },
        {
          name: 'Linen Short Sleeve Shirt',
          variants: [
            { sku: 'SHIRT-LINEN-KHK-M', color: 'KHK', size: 'M', price: 390000, quantity: 15 },
            // Hết hàng: để test tay hiển thị out-of-stock.
            { sku: 'SHIRT-LINEN-KHK-L', color: 'KHK', size: 'L', price: 390000, quantity: 0 },
          ],
        },
      ],
    },
    {
      categorySlug: 'quan',
      products: [
        {
          name: 'Straight Leg Jeans',
          variants: [{ sku: 'PANTS-JEANS-BLU-32', color: 'BLU', size: '32', price: 550000, quantity: 40 }],
        },
        {
          name: 'Chino Trousers',
          variants: [{ sku: 'PANTS-CHINO-KHK-32', color: 'KHK', size: '32', price: 480000, quantity: 25 }],
        },
      ],
    },
    {
      categorySlug: 'giay',
      products: [
        {
          name: 'Running Sneakers',
          variants: [{ sku: 'SHOES-SNEAKER-BLK-42', color: 'BLK', size: '42', price: 890000, quantity: 15 }],
        },
        {
          name: 'Leather Loafers',
          variants: [{ sku: 'SHOES-LOAFER-BRN-41', color: 'BRN', size: '41', price: 1200000, quantity: 10 }],
        },
      ],
    },
    {
      categorySlug: 'phu-kien',
      products: [
        {
          name: 'Leather Belt',
          variants: [
            { sku: 'ACC-BELT-BLK-FREE', color: 'BLK', size: 'FREESIZE', price: 290000, quantity: 35 },
            { sku: 'ACC-BELT-BRN-FREE', color: 'BRN', size: 'FREESIZE', price: 290000, quantity: 20 },
          ],
        },
        {
          name: 'Canvas Tote Bag',
          variants: [{ sku: 'ACC-TOTE-WHT-FREE', color: 'WHT', size: 'FREESIZE', price: 150000, quantity: 60 }],
        },
      ],
    },
  ] satisfies ReadonlyArray<{ categorySlug: DefaultCategorySlug; products: unknown[] }>;

  for (const categorySeed of catalog) {
    const categoryId = categoryIds.get(categorySeed.categorySlug);
    if (!categoryId) throw new Error(`Default category "${categorySeed.categorySlug}" was not seeded`);
    for (const productSeed of categorySeed.products) {
      const productSlug = slugify(productSeed.name, { lower: true, strict: true });
      const product = await transaction.product.upsert({
        where: { slug: productSlug },
        update: {},
        create: {
          name: productSeed.name,
          slug: productSlug,
          categoryId,
          weightGrams: 400,
          // Dữ liệu mẫu cho storefront: publish luôn thay vì để DRAFT mặc định.
          status: 'ACTIVE',
          publishedAt: new Date(),
        },
      });

      // BR-CAT-29: Sản phẩm ACTIVE cần ≥ 3 ảnh. Ảnh mẫu là key giả (không có file trong kho ảnh); chỉ thêm khi chưa có ảnh nào.
      if ((await transaction.productImage.count({ where: { productId: product.id } })) === 0) {
        await transaction.productImage.createMany({
          data: [0, 1, 2].map((n) => ({
            productId: product.id,
            storageKey: `products/${product.id}/seed-${n + 1}`,
            sortOrder: n,
            isPrimary: n === 0,
          })),
        });
      }

      for (const variantSeed of productSeed.variants) {
        const variant = await transaction.productVariant.upsert({
          where: { sku: variantSeed.sku },
          update: {},
          create: {
            productId: product.id,
            sku: variantSeed.sku,
            colorId: colorIds.get(variantSeed.color)!,
            sizeId: sizeIds.get(variantSeed.size)!,
            price: variantSeed.price,
          },
        });
        // quantity > 0 (khác 0 khi tạo qua API thật) để test tay đọc
        // inventory có sẵn số lượng ngay, không cần gọi thêm adjust.
        await transaction.inventory.upsert({
          where: { variantId: variant.id },
          update: {},
          create: { variantId: variant.id, quantity: variantSeed.quantity, reservedQuantity: 0 },
        });
      }
    }
  }

  const productCount = catalog.reduce((n, c) => n + c.products.length, 0);
  const variantCount = catalog.reduce((n, c) => n + c.products.reduce((m, p) => m + p.variants.length, 0), 0);
  return { products: productCount, variants: variantCount };
}

main()
  .then(() => console.log('Seed complete.'))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
