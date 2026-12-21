import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { ConsentChannel } from '#src/modules/administration/compliance/models/consent.model.js';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';

function setup(latest: boolean | null = null) {
  const consents = { append: vi.fn(), latestDecision: vi.fn().mockResolvedValue(latest) };
  const config = { getOrThrow: vi.fn().mockReturnValue('2026-12-01') };
  return { service: new ConsentService(consents as never, config as never), consents };
}

describe('ConsentService', () => {
  it('the consent channel type allows only SIGNUP and ACCOUNT', () => {
    expectTypeOf<ConsentChannel>().toEqualTypeOf<'SIGNUP' | 'ACCOUNT'>();
  });

  it.each([
    [true, true],
    [false, false],
    [null, false],
  ])('treats a latest data_processing decision of %j as consent → %s', async (latest, expected) => {
    const h = setup(latest);

    await expect(h.service.hasDataProcessingConsent('u1')).resolves.toBe(expected);
    expect(h.consents.latestDecision).toHaveBeenCalledWith('u1', 'DATA_PROCESSING');
  });

  it('appends a granted data_processing row with the configured policy version', async () => {
    const h = setup();

    await h.service.recordDataProcessingConsent('u1', 'SIGNUP');

    expect(h.consents.append).toHaveBeenCalledWith({
      userId: 'u1',
      purpose: 'DATA_PROCESSING',
      granted: true,
      policyVersion: '2026-12-01',
      channel: 'SIGNUP',
    });
  });
});
