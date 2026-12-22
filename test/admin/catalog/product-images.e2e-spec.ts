import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { CatalogFixtures } from '../../support/catalog-fixtures.js';
import { createTestApp } from '../../support/create-test-app.js';
import { FakeImageStorage } from '../../support/fake-image-storage.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@product-images.e2e-test.local';
const CODE_PREFIX = 'E2PI';
const MAX_BYTES = 5 * 1024 * 1024;

type Image = { id: string; colorId: string | null; storageKey: string; isPrimary: boolean };

describe('Product images — presign, attach, primary per color, remove (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let catalog: CatalogFixtures;
  let admin: TestAccount;
  let staff: TestAccount;
  const storage = new FakeImageStorage();

  beforeAll(async () => {
    const created = await createTestApp({ imageStorage: storage });
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    catalog = new CatalogFixtures(app, prisma, admin.token, CODE_PREFIX);
  });

  beforeEach(() => storage.failDestroy(null));

  afterAll(async () => {
    await catalog.cleanup();
    await accounts.cleanup();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount) => ({ Authorization: `Bearer ${account.token}` });
  const images = (productId: string) => `/api/v1/admin/products/${productId}/images`;
  const presign = (productId: string, body: Record<string, unknown>, account: TestAccount = admin) =>
    request(server())
      .post(`${images(productId)}/presign`)
      .set(as(account))
      .send(body);
  const attach = (productId: string, body: Record<string, unknown>, account: TestAccount = admin) =>
    request(server()).post(images(productId)).set(as(account)).send(body);
  const patch = (productId: string, imageId: string, body: Record<string, unknown>) =>
    request(server())
      .patch(`${images(productId)}/${imageId}`)
      .set(as(admin))
      .send(body);
  const remove = (productId: string, imageId: string, account: TestAccount = admin) =>
    request(server())
      .delete(`${images(productId)}/${imageId}`)
      .set(as(account));

  /** Key thật do API ký cho Sản phẩm. */
  async function signedKey(productId: string): Promise<string> {
    const res = await presign(productId, { contentType: 'image/webp', size: 1024 }).expect(201);
    return res.body.storageKey as string;
  }

  async function attached(productId: string, colorId: string | null, isPrimary = false): Promise<Image> {
    const res = await attach(productId, { colorId, storageKey: await signedKey(productId), isPrimary }).expect(201);
    return res.body as Image;
  }

  const rows = (productId: string) => prisma.productImage.findMany({ where: { productId } });
  const primaries = async (productId: string, colorId: string) =>
    (await rows(productId)).filter((i) => i.colorId === colorId && i.isPrimary).map((i) => i.id);

  describe('presign', () => {
    it('201 returns uploadUrl, fields, expiresAt and a storageKey under products/<productId>/; the storage signed it', async () => {
      const productId = await catalog.activeProduct();

      const res = await presign(productId, { contentType: 'image/jpeg', size: 2048 }).expect(201);

      expect(res.body).toMatchObject({
        uploadUrl: expect.any(String),
        fields: expect.any(Object),
        expiresAt: expect.any(String),
        storageKey: expect.stringMatching(new RegExp(`^products/${productId}/`)),
      });
      expect(storage.signedKeys).toContain(res.body.storageKey);
    });

    it('a GIF, size 0 and size above 5 MB are 400; an unknown product 404; no token 401; Staff 403', async () => {
      const productId = await catalog.activeProduct();

      for (const body of [
        { contentType: 'image/gif', size: 1024 },
        { contentType: 'image/png', size: 0 },
        { contentType: 'image/png', size: MAX_BYTES + 1 },
      ]) {
        await presign(productId, body).expect(400);
      }
      await presign(randomUUID(), { contentType: 'image/png', size: 1024 }).expect(404);
      await request(server())
        .post(`${images(productId)}/presign`)
        .send({ contentType: 'image/png', size: 1024 })
        .expect(401);
      await presign(productId, { contentType: 'image/png', size: 1024 }, staff).expect(403);
    });
  });

  describe('attach', () => {
    it('a presigned key attaches (201) and the image shows on GET /admin/products/:id', async () => {
      const productId = await catalog.activeProduct();
      const colorId = await catalog.color();
      const storageKey = await signedKey(productId);

      const res = await attach(productId, { colorId, storageKey, isPrimary: true }).expect(201);

      const product = await request(server()).get(`/api/v1/admin/products/${productId}`).set(as(admin)).expect(200);
      expect(product.body.images).toEqual([expect.objectContaining({ id: res.body.id, colorId, storageKey, isPrimary: true })]);
    });

    it('a key presigned for another product is 400 and creates no image', async () => {
      const [productId, other] = [await catalog.activeProduct(), await catalog.activeProduct()];

      await attach(productId, { colorId: await catalog.color(), storageKey: await signedKey(other) }).expect(400);

      expect(await rows(productId)).toEqual([]);
    });

    it('422 when the file is missing, above 5 MB or not JPEG/PNG/WebP; the last two delete the file; no image row', async () => {
      const productId = await catalog.activeProduct();
      const colorId = await catalog.color();
      const [missing, large, gif] = [await signedKey(productId), await signedKey(productId), await signedKey(productId)];
      storage.setImage(missing, null);
      storage.setImage(large, { bytes: MAX_BYTES + 1, format: 'jpg' });
      storage.setImage(gif, { bytes: 1024, format: 'gif' });

      for (const storageKey of [missing, large, gif]) {
        await attach(productId, { colorId, storageKey }).expect(422);
      }

      expect(storage.destroyedKeys).toEqual(expect.arrayContaining([large, gif]));
      expect(storage.destroyedKeys).not.toContain(missing);
      expect(await rows(productId)).toEqual([]);
    });
  });

  describe('BR-CAT-05 primary image per color', () => {
    it('BR-CAT-05: a new primary for color A demotes only A; color B keeps its primary [TC-PRIMG-001]', async () => {
      const productId = await catalog.activeProduct();
      const [colorA, colorB] = [await catalog.color(), await catalog.color()];
      const oldA = await attached(productId, colorA, true);
      const primaryB = await attached(productId, colorB, true);

      const newA = await attached(productId, colorA, true);

      expect(await primaries(productId, colorA)).toEqual([newA.id]);
      expect(await primaries(productId, colorB)).toEqual([primaryB.id]);
      expect((await rows(productId)).find((i) => i.id === oldA.id)?.isPrimary).toBe(false);
    });

    it('two primary attaches for the same color at once end with exactly one primary and no 500', async () => {
      const productId = await catalog.activeProduct();
      const colorId = await catalog.color();
      const [a, b] = [await signedKey(productId), await signedKey(productId)];

      const results = await Promise.all([a, b].map((storageKey) => attach(productId, { colorId, storageKey, isPrimary: true })));

      for (const res of results) expect([201, 409]).toContain(res.status);
      expect(await primaries(productId, colorId)).toHaveLength(1);
    });

    it('PATCH of an image that belongs to another product is 404 and changes nothing', async () => {
      const [productId, other] = [await catalog.activeProduct(), await catalog.activeProduct()];
      const image = await attached(other, await catalog.color());

      await patch(productId, image.id, { isPrimary: true }).expect(404);

      expect((await rows(other))[0]?.isPrimary).toBe(false);
    });
  });

  describe('shared images (no color)', () => {
    it('BR-CAT-05: an image without color is created, read as shared and made primary once per group [TC-OFFER-003]', async () => {
      const productId = await catalog.activeProduct();
      const colorId = await catalog.color();

      const first = await attach(productId, { storageKey: await signedKey(productId), isPrimary: true }).expect(201);
      expect(first.body.colorId).toBeNull();
      const colored = await attached(productId, colorId, true);
      const second = await attach(productId, { colorId: null, storageKey: await signedKey(productId), isPrimary: true }).expect(201);

      expect(await primaries(productId, colorId)).toEqual([colored.id]);
      const shared = (await rows(productId)).filter((i) => i.colorId === null);
      expect(shared.filter((i) => i.isPrimary).map((i) => i.id)).toEqual([second.body.id]);
      const product = await request(server()).get(`/api/v1/admin/products/${productId}`).set(as(admin)).expect(200);
      expect((product.body.images as Image[]).map((i) => i.colorId)).toEqual([null, null, colorId]);
      expect(product.body.images).toContainEqual(expect.objectContaining({ id: first.body.id, colorId: null, isPrimary: false }));
    });

    it('BR-CAT-05: promoting a shared image via PATCH leaves the color primary alone [TC-OFFER-003]', async () => {
      const productId = await catalog.activeProduct();
      const colorId = await catalog.color();
      const colored = await attached(productId, colorId, true);
      const a = (await attach(productId, { storageKey: await signedKey(productId), isPrimary: true }).expect(201)).body as Image;
      const b = (await attach(productId, { storageKey: await signedKey(productId) }).expect(201)).body as Image;

      await patch(productId, b.id, { isPrimary: true }).expect(200);

      const all = await rows(productId);
      expect(all.find((i) => i.id === a.id)?.isPrimary).toBe(false);
      expect(all.find((i) => i.id === b.id)?.isPrimary).toBe(true);
      expect(all.find((i) => i.id === colored.id)?.isPrimary).toBe(true);
    });

    it('BR-CAT-05: two shared primaries cannot coexist at the database level [TC-OFFER-003]', async () => {
      const productId = await catalog.activeProduct();
      const data = (storageKey: string) => ({ productId, colorId: null, storageKey, isPrimary: true });

      await prisma.productImage.create({ data: data(`products/${productId}/${randomUUID()}`) });

      await expect(prisma.productImage.create({ data: data(`products/${productId}/${randomUUID()}`) })).rejects.toMatchObject({ code: 'P2002' });
    });
  });

  describe('remove', () => {
    it('204 deletes the row and the file; a second delete 404; Staff 403', async () => {
      const productId = await catalog.draftProduct();
      const image = await attached(productId, await catalog.color());

      await remove(productId, image.id, staff).expect(403);
      await remove(productId, image.id).expect(204);

      expect(await rows(productId)).toEqual([]);
      expect(storage.destroyedKeys).toContain(image.storageKey);
      await remove(productId, image.id).expect(404);
    });

    it('still 204 when the storage delete fails (best effort); the row is gone', async () => {
      const productId = await catalog.draftProduct();
      const image = await attached(productId, await catalog.color());
      storage.failDestroy();

      await remove(productId, image.id).expect(204);

      expect(await rows(productId)).toEqual([]);
      expect(storage.destroyedKeys).not.toContain(image.storageKey);
    });

    it('BR-CAT-29: deleting an image that leaves an ACTIVE product with fewer than 3 is 400, a 4th image can go [TC-OFFER-007]', async () => {
      const productId = await catalog.activeProduct(undefined, { publishable: true });
      const extra = await attached(productId, null);
      // rows() không sắp xếp: lấy ảnh khác ảnh sắp xoá, nếu không lần xoá thứ hai trả 404 thay vì 400.
      const first = (await rows(productId)).find((image) => image.id !== extra.id)!;

      await remove(productId, extra.id).expect(204);
      await remove(productId, first.id).expect(400);

      expect(await rows(productId)).toHaveLength(3);
      expect(storage.destroyedKeys).not.toContain(first.storageKey);
    });

    it('BR-CAT-29: a DRAFT product can drop below 3 images [TC-OFFER-007]', async () => {
      const productId = await catalog.draftProduct();
      const image = await attached(productId, null);

      await remove(productId, image.id).expect(204);
    });
  });

  describe('ADR 0005: every image write leaves one audit row, presign none (ticket 89)', () => {
    it('TC-AUD-007: attach, update and remove each add one row naming the actor; presign and a 404 delete add none', async () => {
      const productId = await catalog.draftProduct();
      // Đếm dòng của Admin quanh từng thao tác không được ghi; spec này chạy tuần tự nên không lẫn dòng khác.
      const mine = () => prisma.auditLog.count({ where: { actorUserId: admin.id } });
      const beforePresign = await mine();
      const key = await signedKey(productId);
      expect(await mine()).toBe(beforePresign);
      const image = (await attach(productId, { colorId: null, storageKey: key }).expect(201)).body as Image;
      await patch(productId, image.id, { altText: 'Mặt trước' }).expect(200);
      await remove(productId, image.id).expect(204);
      const beforeMissing = await mine();
      await remove(productId, randomUUID()).expect(404);
      expect(await mine()).toBe(beforeMissing);

      const all = await prisma.auditLog.findMany({ where: { entityId: image.id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
      expect(all.map(({ action }) => action)).toEqual(['product-image.create', 'product-image.update', 'product-image.delete']);
      expect(all.every((row) => row.actorUserId === admin.id && typeof row.requestId === 'string')).toBe(true);
      expect(all[1]).toMatchObject({ before: { altText: null }, after: { altText: 'Mặt trước' } });
      expect(all[2].before).toMatchObject({ storageKey: key });
    });
  });
});
