import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { createTestApp } from '../../support/create-test-app.js';
import { TestAccounts, type TestAccount } from '../../support/test-accounts.js';

const EMAIL_DOMAIN = '@admin-roles.e2e-test.local';
const ROLE_PREFIX = 'E2E roles';

type Role = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  accountCount: number;
};

describe('Roles and role assignment — Back-office (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accounts: TestAccounts;
  let admin: TestAccount;
  let staff: TestAccount;
  let roleViewer: TestAccount;
  let accountViewer: TestAccount;
  let systemRoles: { admin: string; staff: string };

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    prisma = created.moduleFixture.get(PrismaService);
    accounts = new TestAccounts(app, created.moduleFixture, EMAIL_DOMAIN);
    admin = await accounts.create('ADMIN');
    staff = await accounts.create('STAFF');
    roleViewer = await accounts.withPermissions([Permission.ADMINISTRATION_ROLE_VIEW]);
    accountViewer = await accounts.withPermissions([Permission.ADMINISTRATION_INTERNAL_ACCOUNT_VIEW]);
    const roles = await prisma.role.findMany({ where: { name: { in: ['Admin', 'Staff'] } } });
    systemRoles = {
      admin: roles.find((r) => r.name === 'Admin')?.id as string,
      staff: roles.find((r) => r.name === 'Staff')?.id as string,
    };
  });

  afterAll(async () => {
    const custom = await prisma.role.findMany({ where: { name: { startsWith: ROLE_PREFIX } }, select: { id: true } });
    const ids = custom.map(({ id }) => id);
    await accounts.cleanup();
    await prisma.userRole.deleteMany({ where: { roleId: { in: ids } } });
    await prisma.role.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const server = () => app.getHttpServer();
  const as = (account: TestAccount | string) => ({
    Authorization: `Bearer ${typeof account === 'string' ? account : account.token}`,
  });
  const roleName = (tag = '') => `${ROLE_PREFIX} ${tag}${randomUUID().slice(0, 8)}`;
  const createRole = (body: Record<string, unknown>, account: TestAccount = admin) =>
    request(server()).post('/api/v1/admin/roles').set(as(account)).send(body);
  const patchRole = (id: string, body: Record<string, unknown>) =>
    request(server()).patch(`/api/v1/admin/roles/${id}`).set(as(admin)).send(body);
  const assign = (accountId: string, roleId: string, account: TestAccount = admin) =>
    request(server()).put(`/api/v1/admin/internal-accounts/${accountId}/roles/${roleId}`).set(as(account));
  const unassign = (accountId: string, roleId: string) =>
    request(server()).delete(`/api/v1/admin/internal-accounts/${accountId}/roles/${roleId}`).set(as(admin));

  async function newRole(permissions: string[] = [Permission.CATALOG_PRODUCT_VIEW]): Promise<Role> {
    return (await createRole({ name: roleName(), permissions }).expect(201)).body as Role;
  }

  describe('permissions', () => {
    it('is 401 without a token and 403 for Staff on every route', async () => {
      const role = await newRole();
      const routes = [
        ['get', '/admin/permissions'],
        ['get', '/admin/roles'],
        ['get', `/admin/roles/${role.id}`],
        ['post', '/admin/roles'],
        ['patch', `/admin/roles/${role.id}`],
        ['delete', `/admin/roles/${role.id}`],
        ['get', `/admin/internal-accounts/${staff.id}/roles`],
        ['put', `/admin/internal-accounts/${staff.id}/roles/${role.id}`],
        ['delete', `/admin/internal-accounts/${staff.id}/roles/${role.id}`],
      ] as const;

      for (const [method, path] of routes) {
        await request(server())[method](`/api/v1${path}`).send({}).expect(401);
        await request(server())[method](`/api/v1${path}`).set(as(staff)).send({}).expect(403);
      }
    });

    it('ROLE_VIEW reads roles but cannot create; INTERNAL_ACCOUNT_VIEW reads account roles but cannot assign', async () => {
      const role = await newRole();

      await request(server()).get('/api/v1/admin/roles').set(as(roleViewer)).expect(200);
      await createRole({ name: roleName(), permissions: [] }, roleViewer).expect(403);
      await request(server())
        .get(`/api/v1/admin/internal-accounts/${staff.id}/roles`)
        .set(as(accountViewer))
        .expect(200);
      await assign(staff.id, role.id, accountViewer).expect(403);
    });
  });

  describe('roles', () => {
    it('GET /admin/permissions lists exactly the Permission enum', async () => {
      const res = await request(server()).get('/api/v1/admin/permissions').set(as(admin)).expect(200);

      const listed = (res.body as { permissions: string[] }[]).flatMap((group) => group.permissions);
      expect([...listed].sort()).toEqual(Object.values(Permission).sort());
    });

    it('POST creates (201); a duplicate name is 409; an unknown permission is 400; the list and detail show it; unknown 404; bad id 400', async () => {
      const name = roleName('create');
      const role = (
        await createRole({ name, description: 'Warehouse', permissions: [Permission.CATALOG_PRODUCT_VIEW] }).expect(201)
      ).body as Role;
      expect(role).toMatchObject({
        name,
        description: 'Warehouse',
        isSystem: false,
        permissions: [Permission.CATALOG_PRODUCT_VIEW],
        accountCount: 0,
      });

      await createRole({ name: name.toUpperCase(), permissions: [] }).expect(409);
      await createRole({ name: roleName(), permissions: ['NOT_A_PERMISSION'] }).expect(400);

      const found: string[] = [];
      for (let page = 1; !found.includes(role.id); page++) {
        const res = await request(server())
          .get('/api/v1/admin/roles')
          .query({ page, limit: 100 })
          .set(as(admin))
          .expect(200);
        found.push(...(res.body.data as Role[]).map((r) => r.id));
        if (page >= (res.body.meta.totalPages as number)) break;
      }
      expect(found).toContain(role.id);
      await request(server()).get(`/api/v1/admin/roles/${role.id}`).set(as(admin)).expect(200);
      await request(server()).get(`/api/v1/admin/roles/${randomUUID()}`).set(as(admin)).expect(404);
      await request(server()).get('/api/v1/admin/roles/not-a-uuid').set(as(admin)).expect(400);
    });

    it('PATCH changes description and permissions; a taken name 409; the Admin role 409; renaming Staff 409; unknown 404', async () => {
      const role = await newRole();
      const taken = await newRole();

      const changed = await patchRole(role.id, {
        description: 'New',
        permissions: [Permission.PRICING_VOUCHER_VIEW],
      }).expect(200);
      expect(changed.body).toMatchObject({ description: 'New', permissions: [Permission.PRICING_VOUCHER_VIEW] });
      await patchRole(role.id, { name: taken.name }).expect(409);
      await patchRole(systemRoles.admin, { description: 'x' }).expect(409);
      await patchRole(systemRoles.staff, { name: roleName('staff') }).expect(409);
      await patchRole(randomUUID(), { description: 'x' }).expect(404);
    });

    it('changing the permissions of an assigned role ends the holder’s session; after login the new permissions apply', async () => {
      const role = await newRole([Permission.CATALOG_PRODUCT_VIEW]);
      const holder = await accounts.withPermissions([Permission.CATALOG_PRODUCT_VIEW]);
      await prisma.userRole.deleteMany({ where: { userId: holder.id } });
      await prisma.userRole.create({ data: { userId: holder.id, roleId: role.id } });
      const token = await accounts.login(holder.email);
      await request(server()).get('/api/v1/admin/vouchers').set(as(token)).expect(403);

      await patchRole(role.id, {
        permissions: [Permission.CATALOG_PRODUCT_VIEW, Permission.PRICING_VOUCHER_VIEW],
      }).expect(200);

      await request(server()).get('/api/v1/admin/vouchers').set(as(token)).expect(401);
      const fresh = await accounts.login(holder.email);
      await request(server()).get('/api/v1/admin/vouchers').set(as(fresh)).expect(200);
    });

    it('DELETE: an unassigned custom role 204; a system role 409; an assigned role 409; unknown 404', async () => {
      const unassigned = await newRole();
      const assigned = await newRole();
      await assign(staff.id, assigned.id).expect(200);
      const remove = (id: string) => request(server()).delete(`/api/v1/admin/roles/${id}`).set(as(admin));

      await remove(unassigned.id).expect(204);
      await remove(systemRoles.staff).expect(409);
      await remove(assigned.id).expect(409);
      await remove(randomUUID()).expect(404);
      await unassign(staff.id, assigned.id).expect(200);
    });
  });

  describe('role assignment', () => {
    it('GET account roles is 200; a Customer id is 404', async () => {
      const customer = await accounts.create('CUSTOMER');

      const res = await request(server())
        .get(`/api/v1/admin/internal-accounts/${staff.id}/roles`)
        .set(as(admin))
        .expect(200);
      expect(res.body).toMatchObject({
        accountId: staff.id,
        roles: expect.arrayContaining([expect.objectContaining({ id: systemRoles.staff })]),
      });
      await request(server()).get(`/api/v1/admin/internal-accounts/${customer.id}/roles`).set(as(admin)).expect(404);
    });

    it('PUT assigns (200) idempotently and ends the account’s session; Admin to a second account 409; unknown role 404', async () => {
      const target = await accounts.create('STAFF');
      const role = await newRole([Permission.PRICING_VOUCHER_VIEW]);

      const first = await assign(target.id, role.id).expect(200);
      const second = await assign(target.id, role.id).expect(200);
      expect(second.body).toEqual(first.body);
      expect((first.body.roles as { id: string }[]).map((r) => r.id)).toContain(role.id);
      await request(server()).get('/api/v1/admin/vouchers').set(as(target)).expect(401);

      await assign(target.id, systemRoles.admin).expect(409);
      await assign(target.id, randomUUID()).expect(404);
    });

    it('DELETE removes a held role (200); removing a role the account does not hold is 404', async () => {
      const target = await accounts.create('STAFF');
      const role = await newRole();
      await assign(target.id, role.id).expect(200);

      const res = await unassign(target.id, role.id).expect(200);

      expect((res.body.roles as { id: string }[]).map((r) => r.id)).not.toContain(role.id);
      await unassign(target.id, role.id).expect(404);
    });
  });
});
