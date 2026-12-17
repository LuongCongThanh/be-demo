import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2SFSC';
const EMAIL_DOMAIN = '@size-chart-storefront.e2e-test.local';

describe('Size chart — Storefront (e2e)', () => {
  let app: INestApplication;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let categoryId: string;
  let visibleSizeId: string;
  let hiddenSizeId: string;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    const prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    catalog = new CatalogFixtures(app, prisma, (await accounts.create('ADMIN')).token, CODE_PREFIX);
    categoryId = await catalog.category();
    visibleSizeId = await catalog.size({ sortOrder: 9100 });
    hiddenSizeId = await catalog.size({ sortOrder: 9101, isHidden: true });
    const key = { garmentType: 'WAISTCOAT', gender: 'WOMEN' } as const;
    await prisma.sizeChartValue.createMany({
      data: [
        { ...key, sizeId: visibleSizeId, measurement: 'CHEST', valueMm: 865 },
        { ...key, sizeId: visibleSizeId, measurement: 'WAIST', valueMm: 700 },
        { ...key, sizeId: hiddenSizeId, measurement: 'CHEST', valueMm: 840 },
        { ...key, sizeId: hiddenSizeId, measurement: 'WAIST', valueMm: 680 },
      ],
    });
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const getProductChart = (productId: string) => request(server()).get(`/api/v1/products/${productId}/size-chart`);

  it('BR-CAT-23: a buyer reads the chart of a product by its garment type and gender, hidden sizes left out [TC-SIZECHART-005]', async () => {
    const productId = await catalog.productRecord({ categoryId, garmentType: 'WAISTCOAT', gender: 'WOMEN', fit: 'REGULAR' });

    const res = await getProductChart(productId).expect(200);

    expect(res.body).toMatchObject({ garmentType: 'WAISTCOAT', gender: 'WOMEN', columns: ['CHEST', 'WAIST'] });
    const visible = res.body.rows.find((row: { sizeId: string }) => row.sizeId === visibleSizeId);
    expect(visible).toEqual({ sizeId: visibleSizeId, code: expect.any(String), name: expect.any(String), values: { CHEST: 86.5, WAIST: 70 } });
    expect(res.body.rows.some((row: { sizeId: string }) => row.sizeId === hiddenSizeId)).toBe(false);
  });

  it('BR-CAT-23: a product whose chart has no rows gets 200 with rows [] [TC-SIZECHART-005]', async () => {
    // Không spec nào ghi bảng SHIRT × WOMEN, nên bảng này rỗng.
    const productId = await catalog.productRecord({ categoryId, garmentType: 'SHIRT', gender: 'WOMEN', fit: 'SLIM' });

    const res = await getProductChart(productId).expect(200);

    expect(res.body).toEqual({ garmentType: 'SHIRT', gender: 'WOMEN', columns: ['NECK', 'CHEST', 'WAIST', 'SLEEVE_LENGTH'], rows: [] });
  });

  it('BR-CAT-23: a product without garment type, a SUIT, a DRAFT or an ARCHIVED product returns 404 [TC-SIZECHART-006]', async () => {
    const plain = await catalog.productRecord({ categoryId, garmentType: null, gender: 'UNISEX' });
    const suit = await catalog.productRecord({ categoryId, garmentType: 'SUIT', gender: 'MEN' });
    const draft = await catalog.productRecord({ categoryId, garmentType: 'WAISTCOAT', gender: 'WOMEN', fit: 'REGULAR', status: 'DRAFT' });
    const archived = await catalog.productRecord({ categoryId, garmentType: 'WAISTCOAT', gender: 'WOMEN', fit: 'REGULAR', status: 'ARCHIVED' });

    await getProductChart(plain).expect(404);
    await getProductChart(suit).expect(404);
    await getProductChart(draft).expect(404);
    await getProductChart(archived).expect(404);
    await getProductChart('00000000-0000-0000-0000-000000000000').expect(404);
    await getProductChart('not-a-uuid').expect(400);
  });
});
