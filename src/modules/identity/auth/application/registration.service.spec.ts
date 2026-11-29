import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { EmailVerificationService } from '#src/modules/identity/auth/application/email-verification.service.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { RegistrationService } from '#src/modules/identity/auth/application/registration.service.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import { GENERIC_RESEND_MESSAGE, MAX_VERIFY_ATTEMPTS } from '#src/modules/identity/auth/domain/auth-rules.js';

function createHarness() {
  const createdUser = { id: 'user-1', email: 'new@example.com' };

  const accounts = {
    findByEmail: vi.fn().mockResolvedValue(null),
    createCustomer: vi.fn().mockResolvedValue(createdUser),
    markEmailVerified: vi.fn().mockResolvedValue(undefined),
  };

  const tokens = {
    findLatestEmailVerification: vi.fn().mockResolvedValue(null),
    incrementEmailVerificationAttempts: vi.fn().mockResolvedValue(undefined),
    // true by default (the claim succeeds); tests override to false to
    // simulate losing the race to a concurrent verifyEmail() call.
    claimEmailVerification: vi.fn().mockResolvedValue(true),
  };

  const transactionRunner = { run: vi.fn((work: () => Promise<unknown>) => work()) };

  const passwordService = {
    hash: vi.fn().mockResolvedValue('hashed-password'),
  };

  const tokenService = {
    createEmailVerificationToken: vi.fn().mockResolvedValue('raw-code-abc'),
    hashRawToken: vi.fn((rawCode: string) => `hash-of-${rawCode}`),
  };

  const mailService = {
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
  };

  const service = new RegistrationService(
    accounts as never,
    passwordService as unknown as PasswordService,
    tokenService as unknown as TokenService,
    mailService as unknown as MailSender,
    transactionRunner as never,
  );
  const verification = new EmailVerificationService(
    accounts as never,
    tokens as never,
    tokenService as unknown as TokenService,
    mailService as unknown as MailSender,
    transactionRunner as never,
  );

  return { service, verification, accounts, tokens, transactionRunner, passwordService, tokenService, mailService };
}

describe('RegistrationService.register', () => {
  // fullName/phone are required on RegisterDto but not what any of these
  // tests are about — a shared valid payload keeps each test's own
  // overrides (the part that actually matters) visible at a glance.
  function validRegisterDto(overrides: Record<string, unknown> = {}) {
    return {
      email: 'new@example.com',
      password: 'Abcde@123456789',
      fullName: 'Nguyen Van A',
      phone: '0912345678',
      ...overrides,
    };
  }

  it('throws ConflictError when the email is already taken', async () => {
    const { service, accounts, passwordService, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue({ id: 'existing-user' });

    await expect(service.register(validRegisterDto({ email: 'taken@example.com' }))).rejects.toThrow(ConflictError);

    expect(passwordService.hash).not.toHaveBeenCalled();
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws ConflictError when the DB unique constraint rejects a concurrent duplicate registration', async () => {
    // The findByEmail pre-check races with another request for the same
    // email: both pass the check, then createCustomer hits the DB's unique
    // constraint on `email`; the adapter reports it as ConflictError.
    const { service, accounts } = createHarness();
    accounts.createCustomer.mockRejectedValue(new ConflictError('Email is already in use'));

    await expect(service.register(validRegisterDto({ email: 'race@example.com' }))).rejects.toThrow(ConflictError);
  });

  it('rethrows an error that is not the `email` conflict unchanged', async () => {
    // Same transaction also creates an EmailVerificationToken with its own
    // unique `tokenHash`. A collision there must not be misreported as
    // "email already in use".
    const { service, tokenService } = createHarness();
    const tokenHashCollision = new Error('Unique constraint failed on token_hash');
    tokenService.createEmailVerificationToken.mockRejectedValue(tokenHashCollision);

    await expect(service.register(validRegisterDto())).rejects.toBe(tokenHashCollision);
  });

  it('rethrows other transaction errors unchanged', async () => {
    const { service, transactionRunner } = createHarness();
    transactionRunner.run.mockRejectedValue(new Error('DB connection lost'));

    await expect(service.register(validRegisterDto())).rejects.toThrow('DB connection lost');
  });

  it('creates the user with a hashed password', async () => {
    const { service, accounts } = createHarness();

    const result = await service.register(validRegisterDto());

    expect(accounts.createCustomer).toHaveBeenCalledWith({
      email: 'new@example.com',
      passwordHash: 'hashed-password',
      fullName: 'Nguyen Van A',
      phone: '0912345678',
    });
    expect(result).toEqual({ id: 'user-1', email: 'new@example.com' });
  });

  it('creates an email verification token inside the same transaction', async () => {
    const { service, tokenService, transactionRunner } = createHarness();
    const inTransaction: boolean[] = [];
    let active = false;
    transactionRunner.run.mockImplementation(async (work: () => Promise<unknown>) => {
      active = true;
      try {
        return await work();
      } finally {
        active = false;
      }
    });
    tokenService.createEmailVerificationToken.mockImplementation(async () => {
      inTransaction.push(active);
      return 'raw-code-abc';
    });

    await service.register(validRegisterDto());

    expect(tokenService.createEmailVerificationToken).toHaveBeenCalledWith('user-1');
    expect(inTransaction).toEqual([true]);
  });

  it('sends the verification email after the transaction commits', async () => {
    const { service, mailService, transactionRunner } = createHarness();
    const callOrder: string[] = [];
    transactionRunner.run.mockImplementation(async (work: () => Promise<unknown>) => {
      const result = await work();
      callOrder.push('transaction-committed');
      return result;
    });
    mailService.sendVerificationEmail.mockImplementation(async () => {
      callOrder.push('mail-sent');
    });

    await service.register(validRegisterDto());

    expect(callOrder).toEqual(['transaction-committed', 'mail-sent']);
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith('new@example.com', 'raw-code-abc');
  });

  it('still creates the user even if sending the verification email fails', async () => {
    const { service, mailService, accounts } = createHarness();
    mailService.sendVerificationEmail.mockRejectedValue(new Error('SMTP down'));

    const result = await service.register(validRegisterDto());

    expect(result).toEqual({ id: 'user-1', email: 'new@example.com' });
    expect(accounts.createCustomer).toHaveBeenCalledTimes(1);
  });

  it('never returns the password hash', async () => {
    const { service } = createHarness();

    const result = await service.register(validRegisterDto());

    expect(result).not.toHaveProperty('passwordHash');
  });
});

describe('EmailVerificationService.verifyEmail', () => {
  const existingUser = { id: 'user-1', email: 'user@example.com' };

  function validRecord(overrides: Record<string, unknown> = {}) {
    return {
      id: 'token-1',
      userId: 'user-1',
      tokenHash: 'hash-of-raw-code',
      attempts: 0,
      verifiedAt: null,
      expiresAt: new Date(Date.now() + 60_000), // 1 minute in the future
      ...overrides,
    };
  }

  it('looks up the pending code by userId, then hashes the given code to compare locally', async () => {
    const { verification, accounts, tokens, tokenService } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord());

    await verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' });

    expect(tokens.findLatestEmailVerification).toHaveBeenCalledWith('user-1');
    expect(tokenService.hashRawToken).toHaveBeenCalledWith('raw-code');
  });

  it('throws NotFoundError when the email does not exist', async () => {
    const { verification, accounts, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(null);

    await expect(verification.verifyEmail({ email: 'nobody@example.com', code: '123456' })).rejects.toThrow(
      NotFoundError,
    );
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when the user has no pending verification code', async () => {
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(null);

    await expect(verification.verifyEmail({ email: 'user@example.com', code: '123456' })).rejects.toThrow(
      NotFoundError,
    );
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws InvalidInputError on replay: a code already verified must be rejected, not treated as idempotent', async () => {
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord({ verifiedAt: new Date() }));

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' })).rejects.toThrow(
      InvalidInputError,
    );
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws InvalidInputError when the code has expired', async () => {
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord({ expiresAt: new Date(Date.now() - 1000) }));

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' })).rejects.toThrow(
      InvalidInputError,
    );
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('throws InvalidInputError once attempts already reached the max, without comparing the code', async () => {
    const { verification, accounts, tokens, tokenService, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord({ attempts: MAX_VERIFY_ATTEMPTS }));

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' })).rejects.toThrow(
      InvalidInputError,
    );
    expect(tokenService.hashRawToken).not.toHaveBeenCalled();
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('increments attempts and throws NotFoundError when the code is wrong, without touching the transaction', async () => {
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord());

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'wrong-code' })).rejects.toThrow(
      NotFoundError,
    );
    expect(tokens.incrementEmailVerificationAttempts).toHaveBeenCalledWith('token-1', MAX_VERIFY_ATTEMPTS);
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('still rejects as invalid when a concurrent guess already pushed attempts to the cap (increment matches zero rows)', async () => {
    // Simulates 2 wrong guesses arriving together when attempts is one below
    // the cap: both read attempts < MAX before either commits, but the
    // adapter's conditional update re-checks attempts < MAX at write time,
    // so only one of them actually increments; the other is a silent no-op.
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord({ attempts: MAX_VERIFY_ATTEMPTS - 1 }));

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'wrong-code' })).rejects.toThrow(
      NotFoundError,
    );
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it('marks both the user and the token as verified in one transaction, then returns a success message', async () => {
    const { verification, accounts, tokens, transactionRunner } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord());

    const result = await verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' });

    // The claim (conditional update) must run before the user update, and
    // its WHERE clause (in the adapter) re-checks verifiedAt: null — that
    // guard is what closes the race window between find and the transaction.
    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(tokens.claimEmailVerification).toHaveBeenCalledWith('token-1');
    expect(accounts.markEmailVerified).toHaveBeenCalledWith('user-1');
    expect(tokens.claimEmailVerification.mock.invocationCallOrder[0]).toBeLessThan(
      accounts.markEmailVerified.mock.invocationCallOrder[0],
    );
    expect(result).toEqual({ message: 'Email verified successfully' });
  });

  it('rejects as already-used, without touching User, when a concurrent request wins the race to claim the code first', async () => {
    // Simulates the TOCTOU window between the find (above) and the
    // transaction: another request's conditional update already flipped
    // verifiedAt, so this request's claim matches zero rows.
    const { verification, accounts, tokens } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokens.findLatestEmailVerification.mockResolvedValue(validRecord());
    tokens.claimEmailVerification.mockResolvedValue(false);

    await expect(verification.verifyEmail({ email: 'user@example.com', code: 'raw-code' })).rejects.toThrow(
      InvalidInputError,
    );
    expect(accounts.markEmailVerified).not.toHaveBeenCalled();
  });
});

describe('EmailVerificationService.resendVerification', () => {
  const existingUser = { id: 'user-1', email: 'user@example.com', emailVerifiedAt: null };

  it('returns the generic message without creating a token when the email does not exist', async () => {
    const { verification, accounts, tokenService, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue(null);

    const result = await verification.resendVerification({ email: 'nobody@example.com' });

    expect(result).toEqual({ message: GENERIC_RESEND_MESSAGE });
    expect(tokenService.createEmailVerificationToken).not.toHaveBeenCalled();
    expect(mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('returns the same generic message without creating a token when the email is already verified', async () => {
    // Same response as "email does not exist" on purpose — this is what
    // hides enumeration; a test change here should be a deliberate one.
    const { verification, accounts, tokenService, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue({ ...existingUser, emailVerifiedAt: new Date() });

    const result = await verification.resendVerification({ email: 'user@example.com' });

    expect(result).toEqual({ message: GENERIC_RESEND_MESSAGE });
    expect(tokenService.createEmailVerificationToken).not.toHaveBeenCalled();
    expect(mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('creates a new token and emails it when the user exists and is not yet verified', async () => {
    const { verification, accounts, tokenService, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    tokenService.createEmailVerificationToken.mockResolvedValue('fresh-code');

    const result = await verification.resendVerification({ email: 'user@example.com' });

    expect(tokenService.createEmailVerificationToken).toHaveBeenCalledWith('user-1');
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith('user@example.com', 'fresh-code');
    expect(result).toEqual({ message: GENERIC_RESEND_MESSAGE });
  });

  it('still returns the generic message even if sending the email fails', async () => {
    const { verification, accounts, mailService } = createHarness();
    accounts.findByEmail.mockResolvedValue(existingUser);
    mailService.sendVerificationEmail.mockRejectedValue(new Error('SMTP down'));

    const result = await verification.resendVerification({ email: 'user@example.com' });

    expect(result).toEqual({ message: GENERIC_RESEND_MESSAGE });
  });
});
