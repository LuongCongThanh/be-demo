import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { PasswordResetService } from '#src/modules/identity/auth/application/password-reset.service.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import type { MailSender } from '#src/infrastructure/mail/mail.port.js';

function createHarness() {
  const accounts = {
    findByEmail: vi.fn().mockResolvedValue(null),
    setPasswordHash: vi.fn().mockResolvedValue(undefined),
  };

  const tokens = {
    findPasswordReset: vi.fn().mockResolvedValue(null),
    // true by default (the claim succeeds); tests override to false to
    // simulate losing the race to a concurrent resetPassword() call.
    claimPasswordReset: vi.fn().mockResolvedValue(true),
    revokeRefreshTokensOf: vi.fn().mockResolvedValue(undefined),
  };

  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };

  const passwordService = {
    hash: vi.fn().mockResolvedValue('hashed-password'),
  };

  const tokenService = {
    hashRawToken: vi.fn((rawCode: string) => `hash-of-${rawCode}`),
    createPasswordResetToken: vi.fn().mockResolvedValue('raw-reset-token-abc'),
  };

  const mailService = {
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  };

  const service = new PasswordResetService(
    accounts as never,
    tokens as never,
    passwordService as unknown as PasswordService,
    tokenService as unknown as TokenService,
    mailService as unknown as MailSender,
    transactionRunner as never,
  );

  return { service, accounts, tokens, transactionRunner, passwordService, tokenService, mailService };
}

describe('PasswordResetService.forgotPassword', () => {
  const GENERIC_MESSAGE = 'If the email exists, a password reset link has been sent.';

  it('returns the generic message without creating a token when the email does not exist', async () => {
    const { service, accounts, tokenService, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue(null);

    const result = await service.forgotPassword({ email: 'nobody@example.com' });

    expect(result).toEqual({ message: GENERIC_MESSAGE });
    expect(tokenService.createPasswordResetToken).not.toHaveBeenCalled();
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('creates a reset token and emails it when the user exists', async () => {
    const { service, accounts, tokenService, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue({ id: 'user-1', email: 'user@example.com' });
    tokenService.createPasswordResetToken.mockResolvedValue('fresh-reset-token');

    const result = await service.forgotPassword({ email: 'user@example.com' });

    expect(tokenService.createPasswordResetToken).toHaveBeenCalledWith('user-1');
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith('user@example.com', 'fresh-reset-token');
    expect(result).toEqual({ message: GENERIC_MESSAGE });
  });

  it('still returns the generic message even if sending the email fails', async () => {
    const { service, accounts, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue({ id: 'user-1', email: 'user@example.com' });
    mailService.sendPasswordResetEmail.mockRejectedValue(new Error('SMTP down'));

    const result = await service.forgotPassword({ email: 'user@example.com' });

    expect(result).toEqual({ message: GENERIC_MESSAGE });
  });
});

describe('PasswordResetService.resetPassword', () => {
  function validResetToken(overrides: Record<string, unknown> = {}) {
    return {
      id: 'reset-token-1',
      userId: 'user-1',
      tokenHash: 'hash-of-raw-reset-token',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      ...overrides,
    };
  }

  function validDto(overrides: Record<string, unknown> = {}) {
    return {
      token: 'raw-reset-token',
      password: 'NewAbcde@123456789',
      confirmPassword: 'NewAbcde@123456789',
      ...overrides,
    };
  }

  it('throws InvalidInputError when the token hash matches no record', async () => {
    const { service, tokens, transactionRunner } = createHarness();
    tokens.findPasswordReset.mockResolvedValue(null);

    await expect(service.resetPassword(validDto())).rejects.toThrow(new InvalidInputError('Invalid or expired token'));
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws InvalidInputError when the token was already used', async () => {
    const { service, tokens, transactionRunner } = createHarness();
    tokens.findPasswordReset.mockResolvedValue(validResetToken({ usedAt: new Date() }));

    await expect(service.resetPassword(validDto())).rejects.toThrow(new InvalidInputError('Invalid or expired token'));
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws InvalidInputError when the token has expired', async () => {
    const { service, tokens, transactionRunner } = createHarness();
    tokens.findPasswordReset.mockResolvedValue(validResetToken({ expiresAt: new Date(Date.now() - 1000) }));

    await expect(service.resetPassword(validDto())).rejects.toThrow(new InvalidInputError('Invalid or expired token'));
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('claims the token, updates the password hash, and revokes every refresh token of the user', async () => {
    const { service, tokens, accounts, passwordService } = createHarness();
    tokens.findPasswordReset.mockResolvedValue(validResetToken());
    passwordService.hash.mockResolvedValue('new-hashed-password');

    const result = await service.resetPassword(validDto());

    // Claim xảy ra TRƯỚC khi hash: xem comment trong resetPassword() về lý do claim trước, hash sau.
    expect(tokens.claimPasswordReset).toHaveBeenCalledWith('reset-token-1');
    expect(tokens.claimPasswordReset.mock.invocationCallOrder[0]).toBeLessThan(
      passwordService.hash.mock.invocationCallOrder[0],
    );
    expect(passwordService.hash).toHaveBeenCalledWith('NewAbcde@123456789');
    expect(accounts.setPasswordHash).toHaveBeenCalledWith('user-1', 'new-hashed-password');
    expect(tokens.revokeRefreshTokensOf).toHaveBeenCalledWith(['user-1']);
    expect(accounts.setPasswordHash.mock.invocationCallOrder[0]).toBeLessThan(
      tokens.revokeRefreshTokensOf.mock.invocationCallOrder[0],
    );
    expect(result).toEqual({ message: 'Password has been reset. Please log in again.' });
  });

  it('rejects as already-used, without changing the password, when a concurrent request wins the race to claim the token first', async () => {
    const { service, tokens, passwordService, accounts } = createHarness();
    tokens.findPasswordReset.mockResolvedValue(validResetToken());
    tokens.claimPasswordReset.mockResolvedValue(false);

    await expect(service.resetPassword(validDto())).rejects.toThrow(new InvalidInputError('Invalid or expired token'));
    // Thua race claim thì không hash lẫn không update gì cả — tránh phí CPU
    // hash một password sẽ bị vứt bỏ (đây chính là fix bug hiệu năng đã tìm ra).
    expect(passwordService.hash).not.toHaveBeenCalled();
    expect(accounts.setPasswordHash).not.toHaveBeenCalled();
  });
});
