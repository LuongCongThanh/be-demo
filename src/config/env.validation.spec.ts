import { describe, expect, it } from 'vitest';
import { validate } from '#src/config/env.validation.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  ADMIN_BOOTSTRAP_EMAIL: 'admin@example.com',
  ADMIN_BOOTSTRAP_PASSWORD: 'Abcde@123456789',
  PRIVACY_POLICY_VERSION: '2026-12-01',
  REDIS_URL: 'redis://localhost:6379',
  PII_HMAC_SECRET: 'p'.repeat(32),
};

describe('validate() — SWAGGER_ENABLED', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])("parses '%s' as %s", (raw, expected) => {
    expect(validate({ ...base, SWAGGER_ENABLED: raw }).SWAGGER_ENABLED).toBe(expected);
  });

  it.each([undefined, ''])('treats %j as unset', (raw) => {
    expect(validate({ ...base, SWAGGER_ENABLED: raw }).SWAGGER_ENABLED).toBeUndefined();
  });

  it.each(['yes', '1', 'TRUE'])("rejects '%s'", (raw) => {
    expect(() => validate({ ...base, SWAGGER_ENABLED: raw })).toThrow(/SWAGGER_ENABLED/);
  });
});

describe('validate() — FRONTEND_URL', () => {
  it('keeps a set value', () => {
    expect(validate({ ...base, FRONTEND_URL: 'http://localhost:3000' }).FRONTEND_URL).toBe('http://localhost:3000');
  });

  // .env.example leaves it blank; a copied blank must fall back to the default link base, not build relative links.
  it('treats an empty value as unset so the default applies', () => {
    expect(validate({ ...base, FRONTEND_URL: '' }).FRONTEND_URL).toBeUndefined();
  });
});

describe('validate() — CMS_URL', () => {
  it.each(['http://localhost:3001', 'https://cms.example.com/admin'])("accepts '%s'", (raw) => {
    expect(validate({ ...base, CMS_URL: raw }).CMS_URL).toBe(raw);
  });

  it('treats an empty value as unset so the default applies', () => {
    expect(validate({ ...base, CMS_URL: '' }).CMS_URL).toBeUndefined();
  });

  it.each(['cms.example.com', 'ftp://cms.example.com'])("rejects '%s'", (raw) => {
    expect(() => validate({ ...base, CMS_URL: raw })).toThrow(/CMS_URL/);
  });
});

describe('validate() — PRIVACY_POLICY_VERSION', () => {
  it.each([undefined, '', '   '])('refuses to start when it is %j (no default version)', (raw) => {
    expect(() => validate({ ...base, PRIVACY_POLICY_VERSION: raw })).toThrow(/PRIVACY_POLICY_VERSION/);
  });
});

describe('validate() — REDIS_URL, TRUST_PROXY (Ticket 107)', () => {
  it.each(['redis://localhost:6379', 'rediss://user:pass@cache.internal:6380/1'])("TC-RL-108: accepts '%s'", (raw) => {
    expect(validate({ ...base, REDIS_URL: raw }).REDIS_URL).toBe(raw);
  });

  it.each([undefined, '', 'http://localhost:6379', 'localhost:6379'])('TC-RL-108: rejects REDIS_URL %j', (raw) => {
    expect(() => validate({ ...base, REDIS_URL: raw })).toThrow(/REDIS_URL/);
  });

  it('TC-RL-108: TRUST_PROXY is optional and parses a hop count', () => {
    expect(validate({ ...base, TRUST_PROXY: '' }).TRUST_PROXY).toBeUndefined();
    expect(validate({ ...base, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
  });

  it.each(['-1', 'yes', '1.5'])("TC-RL-108: rejects TRUST_PROXY '%s'", (raw) => {
    expect(() => validate({ ...base, TRUST_PROXY: raw })).toThrow(/TRUST_PROXY/);
  });
});

describe('validate() — PII_HMAC_SECRET (Ticket 116)', () => {
  it('CMP-07: keeps a 32-character key for the phone search HMAC', () => {
    expect(validate(base).PII_HMAC_SECRET).toBe('p'.repeat(32));
  });

  it.each([undefined, '', 'p'.repeat(31)])('CMP-07: rejects PII_HMAC_SECRET %j', (raw) => {
    expect(() => validate({ ...base, PII_HMAC_SECRET: raw })).toThrow(/PII_HMAC_SECRET/);
  });
});

describe('validate() — GHN_PACKAGE_SIZE_CM (Ticket 130)', () => {
  it.each(['1x1x1', '25x20x8', '200x200x200'])('BR-SHP-01: keeps %s', (raw) => {
    expect(validate({ ...base, GHN_PACKAGE_SIZE_CM: raw }).GHN_PACKAGE_SIZE_CM).toBe(raw);
  });

  it.each([undefined, ''])('BR-SHP-01: treats %j as unset so the default size applies', (raw) => {
    expect(validate({ ...base, GHN_PACKAGE_SIZE_CM: raw }).GHN_PACKAGE_SIZE_CM).toBeUndefined();
  });

  it.each(['25x20', '25x20x8x1', '25 x 20 x 8', '25x20x0', '25x20x201', '25x20x8.5', 'small'])("BR-SHP-01: rejects '%s'", (raw) => {
    expect(() => validate({ ...base, GHN_PACKAGE_SIZE_CM: raw })).toThrow(/GHN_PACKAGE_SIZE_CM/);
  });
});
