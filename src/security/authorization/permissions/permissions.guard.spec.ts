import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '#src/security/authorization/permissions/permissions.guard.js';
import { PERMISSIONS_KEY } from '#src/security/authorization/permissions/permissions.decorator.js';

function createContext(user: unknown): ExecutionContext {
  return {
    getHandler: () => ({}) as never,
    getClass: () => ({}) as never,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

function createGuard(requiredPermissions: string[] | undefined) {
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(requiredPermissions) } as unknown as Reflector;
  return { guard: new PermissionsGuard(reflector), reflector };
}

describe('PermissionsGuard', () => {
  it('allows the request through when the route has no @Authorize() metadata', () => {
    const { guard } = createGuard(undefined);

    expect(guard.canActivate(createContext({ sub: 'user-1', role: 'CUSTOMER' }))).toBe(true);
  });

  it('reads required permissions via the PERMISSIONS_KEY metadata key', () => {
    const { guard, reflector } = createGuard(['CATALOG_PRODUCT_MANAGE']);
    const context = createContext({ sub: 'user-1', role: 'ADMIN' });

    guard.canActivate(context);

    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
  });

  it('denies when the route requires permissions but request.user is missing (guard ran before JwtAuthGuard)', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_MANAGE']);

    expect(guard.canActivate(createContext(undefined))).toBe(false);
  });

  it('allows ADMIN on any permission, computed from the account type', () => {
    const { guard } = createGuard(['ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE', 'CATALOG_PRODUCT_MANAGE']);

    expect(guard.canActivate(createContext({ sub: 'admin-1', role: 'ADMIN' }))).toBe(true);
  });

  it('allows STAFF on a permission of the STAFF matrix', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_VIEW']);

    expect(guard.canActivate(createContext({ sub: 'staff-1', role: 'STAFF' }))).toBe(true);
  });

  it('denies STAFF on an Admin-only permission', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_MANAGE']);

    expect(guard.canActivate(createContext({ sub: 'staff-1', role: 'STAFF' }))).toBe(false);
  });

  it('requires every declared permission: STAFF with one of two is denied', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_VIEW', 'CATALOG_PRODUCT_MANAGE']);

    expect(guard.canActivate(createContext({ sub: 'staff-1', role: 'STAFF' }))).toBe(false);
  });

  it('denies CUSTOMER on any permission', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_VIEW']);

    expect(guard.canActivate(createContext({ sub: 'customer-1', role: 'CUSTOMER' }))).toBe(false);
  });

  it('ignores a permissions claim in the token: a STAFF token claiming a permission is still denied', () => {
    const { guard } = createGuard(['CATALOG_PRODUCT_MANAGE']);

    expect(guard.canActivate(createContext({ sub: 'staff-1', role: 'STAFF', permissions: ['CATALOG_PRODUCT_MANAGE'] }))).toBe(false);
  });
});
