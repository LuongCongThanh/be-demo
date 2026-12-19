import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts } from '../../support/test-accounts.js';

const CODE_PREFIX = 'E2ESFAB';
const EMAIL_DOMAIN = '@storefront-fabrics.e2e-test.local';

describe('Storefront — fabrics (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let navyCode: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    catalog = new CatalogFixtures(app, prisma, (await accounts.create('ADMIN')).token, CODE_PREFIX);

    const navy = await catalog.color();
    navyCode = (await prisma.color.findUniqueOrThrow({ where: { id: navy } })).code;
    ids.winterStripeNavy = await catalog.fabric({ season: 'AUTUMN_WINTER', pattern: 'STRIPE', colorId: navy });
    ids.winterSolidNavy = await catalog.fabric({ season: 'AUTUMN_WINTER', pattern: 'SOLID', colorId: navy });
    ids.summerStripe = await catalog.fabric({ season: 'SPRING_SUMMER', pattern: 'STRIPE' });
    ids.hiddenWinterStripeNavy = await catalog.fabric({ season: 'AUTUMN_WINTER', pattern: 'STRIPE', colorId: navy, isHidden: true });
  });

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  /** Id Vải của spec này trong kết quả (DB test có thể có Vải của spec khác). */
  async function listed(query: Record<string, string>): Promise<string[]> {
    const res = await request(app.getHttpServer()).get('/api/v1/fabrics').query(query).expect(200);
    const mine = new Set(Object.values(ids));
    return res.body
      .map((f: { id: string }) => f.id)
      .filter((id: string) => mine.has(id))
      .sort();
  }

  const sorted = (...keys: string[]) => keys.map((key) => ids[key]).sort();

  it('BR-CAT-24.3: the public list has only visible fabrics, without meters [TC-FAB-005]', async () => {
    expect(await listed({})).toEqual(sorted('winterStripeNavy', 'winterSolidNavy', 'summerStripe'));
    const res = await request(app.getHttpServer()).get('/api/v1/fabrics').expect(200);
    const one = res.body.find((f: { id: string }) => f.id === ids.summerStripe);
    expect(one).toMatchObject({ composition: '100% len', weightGramsPerMeter: 260, isHidden: false });
    expect(Object.keys(one).sort()).toEqual(
      [
        'code',
        'color',
        'composition',
        'id',
        'imageUrl',
        'isHidden',
        'name',
        'pattern',
        'season',
        'source',
        'superGrade',
        'weightGramsPerMeter',
      ].sort(),
    );
  });

  it.each([
    ['season', { season: 'AUTUMN_WINTER' }, ['winterStripeNavy', 'winterSolidNavy']],
    ['pattern', { pattern: 'STRIPE' }, ['winterStripeNavy', 'summerStripe']],
    ['season and pattern', { season: 'AUTUMN_WINTER', pattern: 'STRIPE' }, ['winterStripeNavy']],
  ])('BR-CAT-24.2: filters by %s, combined with AND [TC-FAB-005]', async (_label, query, expected) => {
    expect(await listed(query)).toEqual(sorted(...expected));
  });

  it('BR-CAT-24.2: filters by color code, alone and with season and pattern [TC-FAB-005]', async () => {
    expect(await listed({ color: navyCode })).toEqual(sorted('winterStripeNavy', 'winterSolidNavy'));
    expect(await listed({ color: navyCode, season: 'AUTUMN_WINTER', pattern: 'SOLID' })).toEqual(sorted('winterSolidNavy'));
    expect(await listed({ color: navyCode, season: 'SPRING_SUMMER' })).toEqual([]);
  });

  it('BR-CAT-24.2: an unknown season or pattern is 400 [TC-FAB-005]', async () => {
    await request(app.getHttpServer()).get('/api/v1/fabrics').query({ season: 'MONSOON' }).expect(400);
    await request(app.getHttpServer()).get('/api/v1/fabrics').query({ pattern: 'PAISLEY' }).expect(400);
  });
});
