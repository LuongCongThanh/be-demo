import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { readAdministrativeUnits } from '../../../prisma/administrative-units/administrative-units-sql.js';
import { createTestApp } from '../../support/create-test-app.js';

const CACHEABLE = 'public, max-age=3600, s-maxage=86400';
/** Mã ngoài danh mục thật, xoá sau khi chạy. */
const ACTIVE = '901';
const INACTIVE = '902';

describe('Provinces and wards (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const cleanup = async () => {
    await prisma.ward.deleteMany({ where: { provinceCode: { in: [ACTIVE, INACTIVE] } } });
    await prisma.province.deleteMany({ where: { code: { in: [ACTIVE, INACTIVE] } } });
  };

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    await cleanup();
    await prisma.province.create({
      data: {
        code: ACTIVE,
        name: 'Tỉnh Thử Nghiệm',
        wards: {
          create: [
            { code: '90103', name: 'Xã Ea Thử' },
            { code: '90102', name: 'Xã Đắk Thử' },
            { code: '90101', name: 'Xã Dang Thử' },
            { code: '90104', name: 'Xã Đã Bỏ', isActive: false },
          ],
        },
      },
    });
    await prisma.province.create({
      data: { code: INACTIVE, name: 'Tỉnh Đã Bỏ', isActive: false, wards: { create: { code: '90201', name: 'Xã Còn Lại' } } },
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(`/api/v1${path}`);

  it('BR-ORD-04: anyone lists the active provinces as code and name in Vietnamese order [TC-ADM-003]', async () => {
    const { body } = await get('/provinces').expect(200);
    const units = body as { code: string; name: string }[];

    // Danh mục thật và tỉnh thử đang hoạt động.
    expect(units).toHaveLength(readAdministrativeUnits().provinces.length + 1);
    expect(units).toContainEqual({ code: '79', name: 'Thành phố Hồ Chí Minh' });
    expect(units.map(({ code }) => code)).not.toContain(INACTIVE);
    const names = units.map(({ name }) => name);
    expect(names.slice(0, 3)).toEqual(['Thành phố Bắc Ninh', 'Thành phố Cần Thơ', 'Thành phố Đà Nẵng']);
    expect(names.indexOf('Tỉnh Cà Mau')).toBeLessThan(names.indexOf('Tỉnh Đắk Lắk'));
    expect(names.indexOf('Tỉnh Đồng Tháp')).toBeLessThan(names.indexOf('Tỉnh Gia Lai'));
  });

  it('BR-ORD-04: anyone lists the active wards of one province; an unknown, inactive or malformed province is 404 [TC-ADM-004]', async () => {
    expect((await get(`/provinces/${ACTIVE}/wards`).expect(200)).body).toEqual([
      { code: '90101', name: 'Xã Dang Thử' },
      { code: '90102', name: 'Xã Đắk Thử' },
      { code: '90103', name: 'Xã Ea Thử' },
    ]);
    expect((await get('/provinces/79/wards').expect(200)).body).toContainEqual({ code: '26740', name: 'Phường Sài Gòn' });

    for (const code of ['999', INACTIVE, 'abc', '%00']) {
      const { body } = await get(`/provinces/${code}/wards`).expect(404);
      expect(body).toMatchObject({ statusCode: 404, message: 'Province not found' });
    }
  });

  it('BR-ORD-04: clients and CDNs may cache both lists, never a 404 [TC-ADM-005]', async () => {
    expect((await get('/provinces').expect(200)).headers['cache-control']).toBe(CACHEABLE);
    expect((await get(`/provinces/${ACTIVE}/wards`).expect(200)).headers['cache-control']).toBe(CACHEABLE);
    expect((await get('/provinces/999/wards').expect(404)).headers).not.toHaveProperty('cache-control');
  });
});
