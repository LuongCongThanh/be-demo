import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Runs on a throwaway schema: the shared e2e database holds many ACTIVE unverified Customers created by
// `createTestUser`, so applying the conversion there would change rows other specs depend on.
const TARGET = '20261210090000_legacy_auth_conversion';
const OLD_HASH = '$argon2id$v=19$m=65536,t=3,p=4$legacy$hash';
const CREATED = '2026-01-01T00:00:00.000Z';

interface Row {
  id: string;
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';
  status: 'ACTIVE' | 'DISABLED';
  verifiedAt: string | null;
  googleSubject?: string;
  phone?: string;
}

// Covers every group the conversion must tell apart, including the Google signals ADR 0026 rules out as proof.
const ROWS: Record<string, Row> = {
  googleOnlyOld: {
    id: '00000000-0000-0000-0000-000000000001',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    verifiedAt: CREATED,
    googleSubject: 'g-1',
    phone: '0000000000',
  },
  googleAfterReset: {
    id: '00000000-0000-0000-0000-000000000002',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    verifiedAt: '2026-01-01T00:00:01.000Z',
    googleSubject: 'g-2',
    phone: '0000000000',
  },
  passwordThenGoogle: {
    id: '00000000-0000-0000-0000-000000000003',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    verifiedAt: '2026-02-01T00:00:00.000Z',
    googleSubject: 'g-3',
    phone: '0912345678',
  },
  verifiedPassword: { id: '00000000-0000-0000-0000-000000000004', role: 'CUSTOMER', status: 'ACTIVE', verifiedAt: CREATED },
  unverifiedCustomer: { id: '00000000-0000-0000-0000-000000000005', role: 'CUSTOMER', status: 'ACTIVE', verifiedAt: null },
  unverifiedGoogleCustomer: {
    id: '00000000-0000-0000-0000-000000000006',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    verifiedAt: null,
    googleSubject: 'g-6',
  },
  unverifiedStaff: { id: '00000000-0000-0000-0000-000000000007', role: 'STAFF', status: 'ACTIVE', verifiedAt: null },
  unverifiedAdmin: { id: '00000000-0000-0000-0000-000000000008', role: 'ADMIN', status: 'ACTIVE', verifiedAt: null },
  disabledUnverifiedCustomer: {
    id: '00000000-0000-0000-0000-000000000009',
    role: 'CUSTOMER',
    status: 'DISABLED',
    verifiedAt: null,
  },
};
const CONVERTED = [ROWS.unverifiedCustomer.id, ROWS.unverifiedGoogleCustomer.id];
const UNCHANGED_ROWS = Object.values(ROWS).filter((row) => !CONVERTED.includes(row.id));
const UNCHANGED = UNCHANGED_ROWS.map((row) => row.id);

describe('Migration — legacy Auth data conversion (Ticket 104)', () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  const schema = `migration_legacy_auth_${Date.now()}`;
  let conversionSql: string;

  const readUsers = async () =>
    (
      await db.query<{
        id: string;
        status: string;
        password_hash: string | null;
        phone: string | null;
        google_subject: string | null;
        session_version: number;
        email_verified_at: Date | null;
      }>(
        `SELECT id, status, password_hash, phone, google_subject, session_version, email_verified_at
         FROM users ORDER BY id`,
      )
    ).rows;

  beforeAll(async () => {
    await db.connect();
    await db.query(`CREATE SCHEMA ${schema}`);
    await db.query(`SET search_path TO ${schema}`);
    const migrations = (await readdir('prisma/migrations')).filter((name) => /^\d/.test(name)).sort();
    for (const migration of migrations.filter((name) => name < TARGET)) {
      // Some Prisma-generated migrations qualify objects with "public"; drop it so they target the throwaway schema.
      const sql = await readFile(`prisma/migrations/${migration}/migration.sql`, 'utf8');
      await db.query(sql.replaceAll('"public".', ''));
    }
    conversionSql = await readFile(`prisma/migrations/${TARGET}/migration.sql`, 'utf8');

    for (const [name, row] of Object.entries(ROWS)) {
      await db.query(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role, status, session_version,
           email_verified_at, google_subject, created_at, updated_at)
         VALUES ($1, $2, $3, 'Legacy', $4, $5::"AccountType", $6::"UserStatus", 3, $7, $8, $9, $9)`,
        [
          row.id,
          `${name}@legacy.test`,
          OLD_HASH,
          row.phone ?? '0912345678',
          row.role,
          row.status,
          row.verifiedAt,
          row.googleSubject ?? null,
          CREATED,
        ],
      );
      await db.query(
        `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
         VALUES (gen_random_uuid(), $1, $2, now() + interval '7 days')`,
        [row.id, `refresh-${name}`],
      );
      await db.query(
        `INSERT INTO auth_email_tokens (id, user_id, type, token_hash, expires_at)
         VALUES (gen_random_uuid(), $1, 'PASSWORD_RESET', $2, now() + interval '1 day')`,
        [row.id, `reset-${name}`],
      );
    }
    // Already-closed tokens keep their original timestamps.
    await db.query(
      `INSERT INTO auth_email_tokens (id, user_id, type, token_hash, expires_at, used_at)
       VALUES (gen_random_uuid(), $1, 'ACTIVATION', 'used-activation', now() + interval '1 day', $2)`,
      [ROWS.unverifiedCustomer.id, CREATED],
    );

    await db.query(conversionSql);
  });

  afterAll(async () => {
    await db.query(`DROP SCHEMA ${schema} CASCADE`);
    await db.end();
  });

  it('BR-AUTH-11: moves ACTIVE unverified Customers to PENDING, drops their unverified password and invalidates their sessions', async () => {
    const users = await readUsers();
    for (const id of CONVERTED) {
      expect(users.find((user) => user.id === id)).toMatchObject({
        status: 'PENDING',
        password_hash: null,
        session_version: 4,
        email_verified_at: null,
      });
    }
    // Google link and phone are not part of the conversion; only status, password and sessions change.
    expect(users.find((user) => user.id === ROWS.unverifiedGoogleCustomer.id)?.google_subject).toBe('g-6');

    const { rows: refresh } = await db.query(`SELECT user_id, revoked_at FROM refresh_tokens WHERE user_id = ANY($1)`, [CONVERTED]);
    expect(refresh).toHaveLength(2);
    expect(refresh.every((token) => token.revoked_at !== null)).toBe(true);

    const { rows: emailTokens } = await db.query(
      `SELECT token_hash, used_at, revoked_at FROM auth_email_tokens WHERE user_id = ANY($1) ORDER BY token_hash`,
      [CONVERTED],
    );
    expect(emailTokens.filter((token) => token.token_hash.startsWith('reset-')).every((token) => token.revoked_at !== null)).toBe(true);
    expect(emailTokens.find((token) => token.token_hash === 'used-activation')).toMatchObject({
      used_at: new Date(CREATED),
      revoked_at: null,
    });
  });

  it('BR-AUTH-11: keeps every password that may be real: Google Customers, verified Customers, internal accounts and DISABLED accounts', async () => {
    const users = await readUsers();
    for (const row of UNCHANGED_ROWS) {
      expect(users.find((user) => user.id === row.id)).toMatchObject({
        status: row.status,
        password_hash: OLD_HASH,
        phone: row.phone ?? '0912345678',
        google_subject: row.googleSubject ?? null,
        session_version: 3,
      });
    }

    const { rows: liveRefresh } = await db.query(`SELECT 1 FROM refresh_tokens WHERE user_id = ANY($1) AND revoked_at IS NULL`, [UNCHANGED]);
    expect(liveRefresh).toHaveLength(UNCHANGED.length);
    const { rows: liveEmailTokens } = await db.query(
      `SELECT 1 FROM auth_email_tokens WHERE user_id = ANY($1) AND revoked_at IS NULL AND used_at IS NULL`,
      [UNCHANGED],
    );
    expect(liveEmailTokens).toHaveLength(UNCHANGED.length);
  });

  it('BR-AUTH-11: creates no consent evidence, so converted Customers must still consent before activation', async () => {
    const { rows } = await db.query(`SELECT count(*)::int AS count FROM consents`);
    expect(rows[0].count).toBe(0);
  });

  it('BR-AUTH-11: changes nothing when it runs again', async () => {
    const before = await readUsers();
    const { rows: tokensBefore } = await db.query(`SELECT id, revoked_at FROM auth_email_tokens ORDER BY id`);

    await db.query(conversionSql);

    expect(await readUsers()).toEqual(before);
    const { rows: tokensAfter } = await db.query(`SELECT id, revoked_at FROM auth_email_tokens ORDER BY id`);
    expect(tokensAfter).toEqual(tokensBefore);
  });
});
