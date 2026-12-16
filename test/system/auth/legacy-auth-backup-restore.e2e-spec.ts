import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Rehearses the release runbook (docs/supporting/guides/legacy-auth-conversion-runbook.md) on a throwaway schema:
// inventory → backup → conversion migration → restore. The shared e2e database holds many ACTIVE unverified Customers,
// so the scripts never run there. The backup schema name is made unique per run the same way.
const TARGET = '20261210090000_legacy_auth_conversion';
const OLD_HASH = '$argon2id$v=19$m=65536,t=3,p=4$legacy$hash';
const NEW_HASH = '$argon2id$v=19$m=65536,t=3,p=4$owner$set-after-conversion';
const CREATED = '2026-01-01T00:00:00.000Z';

const ID = {
  unverified: '00000000-0000-0000-0000-000000000101',
  unverifiedGoogle: '00000000-0000-0000-0000-000000000102',
  activatedAfter: '00000000-0000-0000-0000-000000000103',
  linkRequestedAfter: '00000000-0000-0000-0000-000000000104',
  emailChangedAfter: '00000000-0000-0000-0000-000000000108',
  sessionBumpedAfter: '00000000-0000-0000-0000-000000000109',
  verified: '00000000-0000-0000-0000-000000000105',
  staff: '00000000-0000-0000-0000-000000000106',
  disabled: '00000000-0000-0000-0000-000000000107',
};
const CONVERTED = [ID.unverified, ID.unverifiedGoogle, ID.activatedAfter, ID.linkRequestedAfter, ID.emailChangedAfter, ID.sessionBumpedAfter];
const SKIPPED = [ID.activatedAfter, ID.emailChangedAfter, ID.sessionBumpedAfter];
const RESTORABLE = [ID.unverified, ID.unverifiedGoogle, ID.linkRequestedAfter];

type Snapshot = { users: unknown[]; refresh: unknown[]; email: unknown[] };

describe('Runbook — legacy Auth backup and restore (Ticket 104)', () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  const stamp = Date.now();
  const schema = `runbook_legacy_auth_${stamp}`;
  const backupSchema = `legacy_auth_backup_${stamp}`;
  const script = async (path: string) => (await readFile(path, 'utf8')).replaceAll('legacy_auth_backup', backupSchema);
  let backupSql: string;
  let restoreSql: string;
  let conversionSql: string;
  let beforeMigration: Snapshot;
  let backupCounts: Record<string, number>;
  let restoreCounts: Record<string, number>;
  let afterRestore: Snapshot;
  let inventoryBefore: Record<string, number>;
  let inventoryAfter: Record<string, number>;

  const snapshot = async (): Promise<Snapshot> => ({
    users: (
      await db.query(
        `SELECT id, email, status, password_hash, phone, google_subject, session_version, email_verified_at, updated_at
         FROM users ORDER BY id`,
      )
    ).rows,
    refresh: (await db.query(`SELECT id, user_id, revoked_at FROM refresh_tokens ORDER BY id`)).rows,
    email: (await db.query(`SELECT id, user_id, used_at, revoked_at FROM auth_email_tokens ORDER BY id`)).rows,
  });
  const rowsOf = (snap: Snapshot, ids: string[]) => ({
    users: snap.users.filter((r) => ids.includes((r as { id: string }).id)),
    refresh: snap.refresh.filter((r) => ids.includes((r as { user_id: string }).user_id)),
    email: snap.email.filter((r) => ids.includes((r as { user_id: string }).user_id)),
  });
  /** Counts the script's last statement returns; pg gives an array of results for a multi-statement script. */
  const countsOf = (result: unknown) => {
    const last = (Array.isArray(result) ? result.at(-1) : result) as { rows: Record<string, unknown>[] };
    return Object.fromEntries(Object.entries(last.rows[0] ?? {}).map(([k, v]) => [k, Number(v)]));
  };

  async function insertUser(id: string, name: string, role: string, status: string, verifiedAt: string | null, google: string | null = null) {
    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, status, session_version,
         email_verified_at, google_subject, created_at, updated_at)
       VALUES ($1, $2, $3, 'Legacy', '0912345678', $4::"AccountType", $5::"UserStatus", 3, $6, $7, $8, $8)`,
      [id, `${name}@legacy.test`, OLD_HASH, role, status, verifiedAt, google, CREATED],
    );
    await db.query(`INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (gen_random_uuid(), $1, $2, now() + interval '7 days')`, [
      id,
      `refresh-${name}`,
    ]);
    await db.query(
      `INSERT INTO auth_email_tokens (id, user_id, type, token_hash, expires_at)
       VALUES (gen_random_uuid(), $1, 'PASSWORD_RESET', $2, now() + interval '1 day')`,
      [id, `reset-${name}`],
    );
  }

  beforeAll(async () => {
    await db.connect();
    await db.query(`CREATE SCHEMA ${schema}`);
    await db.query(`SET search_path TO ${schema}`);
    const migrations = (await readdir('prisma/migrations')).filter((name) => /^\d/.test(name)).sort();
    for (const migration of migrations.filter((name) => name < TARGET)) {
      const sql = await readFile(`prisma/migrations/${migration}/migration.sql`, 'utf8');
      await db.query(sql.replaceAll('"public".', ''));
    }
    conversionSql = await readFile(`prisma/migrations/${TARGET}/migration.sql`, 'utf8');
    backupSql = await script('scripts/legacy-auth-backup.sql');
    restoreSql = await script('scripts/legacy-auth-restore.sql');

    await insertUser(ID.unverified, 'unverified', 'CUSTOMER', 'ACTIVE', null);
    await insertUser(ID.unverifiedGoogle, 'unverified-google', 'CUSTOMER', 'ACTIVE', null, 'g-102');
    await insertUser(ID.activatedAfter, 'activated-after', 'CUSTOMER', 'ACTIVE', null);
    await insertUser(ID.linkRequestedAfter, 'link-requested-after', 'CUSTOMER', 'ACTIVE', null);
    await insertUser(ID.emailChangedAfter, 'email-changed-after', 'CUSTOMER', 'ACTIVE', null);
    await insertUser(ID.sessionBumpedAfter, 'session-bumped-after', 'CUSTOMER', 'ACTIVE', null);
    await insertUser(ID.verified, 'verified', 'CUSTOMER', 'ACTIVE', CREATED, 'g-105');
    await insertUser(ID.staff, 'staff', 'STAFF', 'ACTIVE', null);
    await insertUser(ID.disabled, 'disabled', 'CUSTOMER', 'DISABLED', null);

    // Runbook order: backup, then the migration, then what owners do before anyone restores.
    const inventorySql = await readFile('scripts/legacy-auth-inventory.sql', 'utf8');
    const inventory = async () =>
      Object.fromEntries((await db.query<{ group: string; accounts: number }>(inventorySql)).rows.map((r) => [r.group, r.accounts]));
    inventoryBefore = await inventory();
    beforeMigration = await snapshot();
    backupCounts = countsOf(await db.query(backupSql));
    await db.query(conversionSql);
    inventoryAfter = await inventory();
    // The owner sets a password through the activation link: ACTIVE again with a new hash and one more session bump.
    await db.query(
      `UPDATE users SET status = 'ACTIVE', password_hash = $2, email_verified_at = now(), session_version = session_version + 1 WHERE id = $1`,
      [ID.activatedAfter, NEW_HASH],
    );
    // Another owner only asks for a new activation link: a fresh token, account untouched.
    await db.query(
      `INSERT INTO auth_email_tokens (id, user_id, type, token_hash, expires_at)
       VALUES (gen_random_uuid(), $1, 'ACTIVATION', 'activation-after-conversion', now() + interval '1 day')`,
      [ID.linkRequestedAfter],
    );
    // Each guard condition on its own: the email moved (still PENDING, no password, version + 1), or one more session bump.
    await db.query(`UPDATE users SET email = 'moved@legacy.test' WHERE id = $1`, [ID.emailChangedAfter]);
    await db.query(`UPDATE users SET session_version = session_version + 1 WHERE id = $1`, [ID.sessionBumpedAfter]);
    // A backed-up email token used after the conversion (by hand on the DB) stays used: restore never reopens it.
    await db.query(`UPDATE auth_email_tokens SET used_at = now() WHERE token_hash = 'reset-unverified'`);
    restoreCounts = countsOf(await db.query(restoreSql));
    afterRestore = await snapshot();
  });

  afterAll(async () => {
    await db.query(`DROP SCHEMA IF EXISTS ${backupSchema} CASCADE`);
    await db.query(`DROP SCHEMA ${schema} CASCADE`);
    await db.end();
  });

  it('TC-LAC-001 (AC01): backup, migration and restore return every untouched converted account and its tokens to the pre-migration rows', () => {
    expect(backupCounts).toEqual({ users: 6, refresh_tokens: 6, auth_email_tokens: 6 });
    expect(restoreCounts).toMatchObject({
      restored: 3,
      already_restored: 0,
      skipped_changed_since_conversion: 3,
      reopened_refresh_tokens: 3,
      reopened_email_tokens: 2,
    });
    expect(rowsOf(afterRestore, RESTORABLE).users).toEqual(rowsOf(beforeMigration, RESTORABLE).users);
    expect(rowsOf(afterRestore, RESTORABLE).refresh).toEqual(rowsOf(beforeMigration, RESTORABLE).refresh);
    const backedUpEmail = rowsOf(beforeMigration, [ID.unverifiedGoogle, ID.linkRequestedAfter]).email;
    expect(
      rowsOf(afterRestore, [ID.unverifiedGoogle, ID.linkRequestedAfter]).email.filter((t) =>
        backedUpEmail.some((b) => (b as { id: string }).id === (t as { id: string }).id),
      ),
    ).toEqual(backedUpEmail);
  });

  it('TC-LAC-001 (AC01): an activation link issued after the backup stops working once its account is restored', async () => {
    const { rows } = await db.query(`SELECT revoked_at FROM auth_email_tokens WHERE token_hash = 'activation-after-conversion'`);
    expect(rows[0].revoked_at).not.toBeNull();
    expect(restoreCounts.revoked_new_email_tokens).toBe(1);
  });

  it('TC-LAC-001 (AC01): a backed-up email token used after the conversion is not reopened', async () => {
    const { rows } = await db.query(`SELECT used_at, revoked_at FROM auth_email_tokens WHERE token_hash = 'reset-unverified'`);
    expect(rows[0].used_at).not.toBeNull();
    expect(rows[0].revoked_at).not.toBeNull();
  });

  it('TC-LAC-002 (AC01): an account whose email moved or whose sessions were bumped again after the conversion is skipped', () => {
    expect(rowsOf(afterRestore, [ID.emailChangedAfter]).users[0]).toMatchObject({
      status: 'PENDING',
      password_hash: null,
      email: 'moved@legacy.test',
    });
    expect(rowsOf(afterRestore, [ID.sessionBumpedAfter]).users[0]).toMatchObject({ status: 'PENDING', password_hash: null, session_version: 5 });
    for (const id of SKIPPED) {
      const refresh = rowsOf(afterRestore, [id]).refresh as { revoked_at: Date | null }[];
      expect(refresh.every((t) => t.revoked_at !== null)).toBe(true);
    }
  });

  it('TC-LAC-002 (AC01): an account its owner activated after the conversion is skipped and keeps the new password', () => {
    expect(rowsOf(afterRestore, [ID.activatedAfter]).users[0]).toMatchObject({ status: 'ACTIVE', password_hash: NEW_HASH, session_version: 5 });
    const refresh = rowsOf(afterRestore, [ID.activatedAfter]).refresh as { revoked_at: Date | null }[];
    expect(refresh.every((t) => t.revoked_at !== null)).toBe(true);
  });

  it('TC-LAC-003 (AC01): accounts outside the converted group are never touched by backup, migration or restore', () => {
    const others = [ID.verified, ID.staff, ID.disabled];
    expect(rowsOf(afterRestore, others)).toEqual(rowsOf(beforeMigration, others));
  });

  it('TC-LAC-004 (AC01): a second backup fails instead of overwriting, and a second restore changes nothing', async () => {
    await expect(db.query(backupSql)).rejects.toThrow(/already exists/);
    const again = countsOf(await db.query(restoreSql));
    expect(again).toMatchObject({ restored: 0, already_restored: 3, skipped_changed_since_conversion: 3, revoked_new_email_tokens: 0 });
    expect(await snapshot()).toEqual(afterRestore);
  });

  it('TC-LAC-005 (AC03): the inventory before and after the conversion returns counts only and shows exactly the backed-up group moving to PENDING', () => {
    expect(inventoryBefore['customer_active_unverified_to_convert:has_password']).toBe(backupCounts.users);
    expect(inventoryAfter['customer_active_unverified_to_convert:has_password']).toBeUndefined();
    expect(inventoryAfter['customer_pending:no_password']).toBe(backupCounts.users);
    const untouched = Object.keys(inventoryBefore).filter((group) => !group.startsWith('customer_active_unverified_to_convert'));
    for (const group of untouched) expect(inventoryAfter[group]).toBe(inventoryBefore[group]);
  });
});
