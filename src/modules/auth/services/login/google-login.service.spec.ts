import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { GoogleLoginService } from '#src/modules/auth/services/login/google-login.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';

function createHarness() {
  const accounts = {
    findByGoogleSubjectOrEmail: vi.fn().mockResolvedValue(null),
    createCustomer: vi.fn(),
    linkGoogleSubject: vi.fn(),
  };
  const google = {
    verify: vi.fn().mockResolvedValue({ subject: 'g-1', email: 'user@example.com', emailVerified: true, name: 'User' }),
  };
  const passwordService = { hash: vi.fn().mockResolvedValue('hashed') };
  const tokenService = { createRefreshToken: vi.fn().mockResolvedValue('raw-refresh-token') };
  const jwtService = { sign: vi.fn().mockReturnValue('signed-access-token') };
  const config = { get: vi.fn().mockReturnValue('google-client-id') };

  const issuer = new SessionIssuerService(tokenService as unknown as TokenService, jwtService as unknown as JwtService);
  const service = new GoogleLoginService(
    accounts as never,
    google as never,
    passwordService as unknown as PasswordService,
    issuer,
    config as unknown as ConfigService,
  );

  return { service, accounts, google, tokenService };
}

function customer(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'user@example.com',
    fullName: 'User',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    sessionVersion: 0,
    googleSubject: 'g-1',
    ...overrides,
  };
}

describe('GoogleLoginService.googleLogin', () => {
  it('rejects the backoffice surface with the generic error before verifying the idToken (US-1202 AC3)', async () => {
    const { service, google, accounts, tokenService } = createHarness();

    await expect(service.googleLogin('id-token', 'backoffice')).rejects.toThrow(new UnauthenticatedError('Invalid Google credentials'));
    expect(google.verify).not.toHaveBeenCalled();
    expect(accounts.findByGoogleSubjectOrEmail).not.toHaveBeenCalled();
    expect(tokenService.createRefreshToken).not.toHaveBeenCalled();
  });

  it('signs in an existing Customer on the storefront surface', async () => {
    const { service, accounts, google } = createHarness();
    accounts.findByGoogleSubjectOrEmail.mockResolvedValue(customer());

    const result = await service.googleLogin('id-token', 'storefront');

    expect(google.verify).toHaveBeenCalledWith('id-token', 'google-client-id');
    expect(result.user.role).toBe('CUSTOMER');
  });

  it.each(['STAFF', 'ADMIN'] as const)('rejects a %s account on the storefront surface with the generic error', async (role) => {
    const { service, accounts, tokenService } = createHarness();
    accounts.findByGoogleSubjectOrEmail.mockResolvedValue(customer({ role }));

    await expect(service.googleLogin('id-token', 'storefront')).rejects.toThrow(new UnauthenticatedError('Invalid Google credentials'));
    expect(tokenService.createRefreshToken).not.toHaveBeenCalled();
  });
});
