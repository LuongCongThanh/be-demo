import { describe, expect, it } from 'vitest';
import { validate } from '#src/config/env.validation.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  ADMIN_BOOTSTRAP_EMAIL: 'admin@example.com',
  ADMIN_BOOTSTRAP_PASSWORD: 'Abcde@123456789',
  PRIVACY_POLICY_VERSION: '2026-12-01',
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
