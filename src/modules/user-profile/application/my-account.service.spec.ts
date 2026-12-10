import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { ADMIN_PERMISSIONS, STAFF_PERMISSIONS } from '#src/security/contracts/role-permissions.js';
import { MyAccountService } from '#src/modules/user-profile/application/my-account.service.js';
import { FakeSignInMethods, InMemoryProfiles } from '#src/modules/user-profile/application/testing/profile-test-fakes.js';

function setup() {
  const profiles = new InMemoryProfiles();
  const auth = new FakeSignInMethods();
  return { profiles, auth, service: new MyAccountService(profiles, auth) };
}

describe('MyAccountService.getMe', () => {
  it('US-506: a customer sees the profile, locales and sign-in methods, and no role or permissions', async () => {
    const { profiles, auth, service } = setup();
    profiles.add({ id: 'c1', email: 'c1@x.local', fullName: 'Khach', phone: '0912345678', interfaceLocale: 'en', emailLocale: 'vi' });
    auth.methods.set('c1', { hasPassword: false, googleLinked: true });

    await expect(service.getMe({ accountId: 'c1', accountType: 'CUSTOMER' })).resolves.toEqual({
      id: 'c1',
      email: 'c1@x.local',
      fullName: 'Khach',
      accountType: 'CUSTOMER',
      phone: '0912345678',
      interfaceLocale: 'en',
      emailLocale: 'vi',
      hasPassword: false,
      googleLinked: true,
    });
  });

  it.each([
    ['STAFF', STAFF_PERMISSIONS],
    ['ADMIN', ADMIN_PERMISSIONS],
  ] as const)('US-1204: a %s sees the role and the permissions of that role, and no customer fields', async (accountType, permissions) => {
    const { profiles, service } = setup();
    profiles.add({ id: 's1', email: 's1@x.local', fullName: null, phone: '0900000000' });

    const me = await service.getMe({ accountId: 's1', accountType });

    expect(me).toEqual({ id: 's1', email: 's1@x.local', fullName: null, accountType, role: accountType, permissions: [...permissions].sort() });
  });
});

describe('MyAccountService.updateMe', () => {
  it('US-506 AC1: a customer changes name, phone and locales', async () => {
    const { profiles, service } = setup();
    profiles.add({ id: 'c1' });

    const me = await service.updateMe(
      { accountId: 'c1', accountType: 'CUSTOMER' },
      { fullName: 'Moi', phone: '0987654321', interfaceLocale: 'en', emailLocale: 'en' },
    );

    expect(profiles.rows.get('c1')).toMatchObject({ fullName: 'Moi', phone: '0987654321', interfaceLocale: 'en', emailLocale: 'en' });
    expect(me).toMatchObject({ fullName: 'Moi', phone: '0987654321' });
  });

  it.each(['STAFF', 'ADMIN'] as const)('US-1204 AC1: a %s changes the name', async (accountType) => {
    const { profiles, service } = setup();
    profiles.add({ id: 's1' });

    const me = await service.updateMe({ accountId: 's1', accountType }, { fullName: 'Quan Ly' });

    expect(profiles.rows.get('s1')?.fullName).toBe('Quan Ly');
    expect(me).toMatchObject({ fullName: 'Quan Ly', role: accountType });
  });

  it.each([{ phone: '0912345678' }, { interfaceLocale: 'en' as const }, { emailLocale: 'en' as const }])(
    'US-1204 AC1: an internal account sending a customer-only field %o is 400 and changes nothing',
    async (changes) => {
      const { profiles, service } = setup();
      profiles.add({ id: 's1', fullName: 'Cu' });

      await expect(service.updateMe({ accountId: 's1', accountType: 'STAFF' }, { fullName: 'Moi', ...changes })).rejects.toBeInstanceOf(
        InvalidInputError,
      );
      expect(profiles.rows.get('s1')).toMatchObject({ fullName: 'Cu', phone: null, interfaceLocale: 'vi', emailLocale: 'vi' });
    },
  );
});
