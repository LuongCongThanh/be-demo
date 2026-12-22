import { ConfigService } from '@nestjs/config';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ConsentChannel, ConsentPurpose } from '#src/modules/administration/compliance/models/consent.model.js';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';
import { InMemoryConsentRepository, type StoredConsent } from '#src/modules/administration/compliance/testing/in-memory-consent.repository.js';

const POLICY = '2026-12-01';

/** `latest` seeds one earlier decision of `purpose` for `u1`; `other` seeds a decision of the other purpose first. */
function setup(options: { purpose?: ConsentPurpose; latest?: boolean | null; other?: boolean } = {}) {
  const consents = new InMemoryConsentRepository();
  const purpose = options.purpose ?? 'MARKETING_EMAIL';
  const otherPurpose: ConsentPurpose = purpose === 'MARKETING_EMAIL' ? 'DATA_PROCESSING' : 'MARKETING_EMAIL';
  if (options.other !== undefined) consents.seed(row(otherPurpose, options.other, 'SIGNUP'));
  const seeded = options.latest == null ? null : consents.seed(row(purpose, options.latest, 'SIGNUP'));
  const service = new ConsentService(consents, new ConfigService({ PRIVACY_POLICY_VERSION: POLICY }));
  return { service, consents, seeded };
}

function row(purpose: ConsentPurpose, granted: boolean, channel: ConsentChannel, policyVersion = '2026-01-01') {
  return { userId: 'u1', purpose, granted, policyVersion, channel };
}

const marketingRows = (rows: StoredConsent[]) => rows.filter((r) => r.purpose === 'MARKETING_EMAIL');

describe('ConsentService', () => {
  it('the consent channel type allows only SIGNUP and ACCOUNT', () => {
    expectTypeOf<ConsentChannel>().toEqualTypeOf<'SIGNUP' | 'ACCOUNT'>();
  });

  it.each([
    [true, true],
    [false, false],
    [null, false],
  ])('treats a latest data_processing decision of %j as consent → %s, ignoring marketing rows', async (latest, expected) => {
    const h = setup({ purpose: 'DATA_PROCESSING', latest, other: true });

    await expect(h.service.hasDataProcessingConsent('u1')).resolves.toBe(expected);
  });

  it('appends a granted data_processing row with the configured policy version', async () => {
    const h = setup();

    await h.service.recordDataProcessingConsent('u1', 'SIGNUP');

    expect(h.consents.rows).toEqual([expect.objectContaining(row('DATA_PROCESSING', true, 'SIGNUP', POLICY))]);
  });

  it.each([
    [true, true],
    [false, true],
    [null, false],
  ])('CMP-03, US-509 AC1: treats a latest marketing_email decision of %j as a recorded choice → %s', async (latest, expected) => {
    const h = setup({ latest, other: true });

    await expect(h.service.hasMarketingDecision('u1')).resolves.toBe(expected);
  });

  it.each([true, false])('CMP-03: appends a separate marketing_email row granted=%s with the configured policy version', async (granted) => {
    const h = setup();

    await h.service.recordMarketingChoice('u1', granted, 'ACCOUNT');

    expect(h.consents.rows).toEqual([expect.objectContaining(row('MARKETING_EMAIL', granted, 'ACCOUNT', POLICY))]);
  });
});

describe('ConsentService — marketing email choice in account settings (US-509 AC2)', () => {
  it('CMP-03, US-509 AC2: without any decision reads { granted: null, decidedAt: null }, even with a data_processing row', async () => {
    const h = setup({ other: true });

    await expect(h.service.getMarketingChoice('u1')).resolves.toEqual({ granted: null, decidedAt: null });
  });

  it('CMP-03, US-509 AC2: reads the latest decision and when it was made', async () => {
    const h = setup({ latest: false });

    await expect(h.service.getMarketingChoice('u1')).resolves.toEqual({ granted: false, decidedAt: h.seeded!.createdAt });
  });

  it.each([
    ['no decision yet', null, true],
    ['no decision yet', null, false],
    ['an opposite decision', true, false],
    ['an opposite decision', false, true],
  ])('CMP-03, US-509 AC2: with %s (%j), changing to %s appends one ACCOUNT row and returns the new latest', async (_label, latest, granted) => {
    const h = setup({ latest });
    const before = marketingRows(h.consents.rows).length;

    const result = await h.service.changeMarketingChoice('u1', granted);

    const rows = marketingRows(h.consents.rows);
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toEqual(expect.objectContaining(row('MARKETING_EMAIL', granted, 'ACCOUNT', POLICY)));
    expect(result).toEqual({ granted, decidedAt: rows.at(-1)!.createdAt });
  });

  it.each([true, false])(
    'CMP-03, US-509 AC2: sending the current value %s again appends nothing and returns the existing decision',
    async (granted) => {
      const h = setup({ latest: granted });

      await expect(h.service.changeMarketingChoice('u1', granted)).resolves.toEqual({ granted, decidedAt: h.seeded!.createdAt });

      expect(h.consents.rows).toHaveLength(1);
    },
  );
});
