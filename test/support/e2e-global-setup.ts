import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { parseEnv } from 'node:util';
import { Client } from 'pg';
import { validate } from '#src/config/env.validation.js';
import { CONTRACT_OPERATIONS_FILE } from './contract-operation-recorder.js';

const MIGRATIONS_DIR = new URL('../../prisma/migrations/', import.meta.url);

/** Trạng thái một dòng của `_prisma_migrations`, như Prisma đọc nó. */
export type MigrationState = 'applied' | 'rolled_back' | 'failed';

export interface MigrationRow {
  name: string;
  state: MigrationState;
}

/**
 * So migration của DB test với thư mục `prisma/migrations` của checkout này; trả lời lỗi kèm lệnh sửa,
 * hoặc `undefined` khi khớp. Migration đã chạy mà checkout không có (đổi tên sau rebase, bị squash bỏ,
 * của worktree khác) hoặc chạy lỗi thì phải reset; chưa chạy hay đã rolled back thì `migrate deploy` là đủ.
 * Lệnh sửa là `scripts/test-db-sync.sh`: tự nạp `.env.test`, chỉ chạy trên DB `*_test` và seed như CI.
 */
export function migrationMismatch(rows: MigrationRow[], local: string[]): string | undefined {
  const localNames = new Set(local);
  const named = (state: MigrationState): Set<string> => new Set(rows.filter((row) => row.state === state).map((row) => row.name));
  const applied = named('applied');
  const failed = [...named('failed')].filter((name) => !applied.has(name));
  const extra = [...applied].filter((name) => !localNames.has(name));
  const pending = local.filter((name) => !applied.has(name) && !failed.includes(name));
  if (extra.length + failed.length + pending.length === 0) return undefined;
  const needsReset = extra.length + failed.length > 0;
  const lines = ['Migration của DB test lệch với prisma/migrations:'];
  if (extra.length) lines.push(`- chỉ có ở DB: ${extra.join(', ')}`);
  if (failed.length) lines.push(`- chạy lỗi: ${failed.join(', ')}`);
  if (pending.length) lines.push(`- chưa chạy: ${pending.join(', ')}`);
  lines.push(
    needsReset
      ? 'Sửa: bash scripts/test-db-sync.sh --reset (xoá mọi dữ liệu của DB test: agent hỏi người dùng trước)'
      : 'Sửa: bash scripts/test-db-sync.sh',
  );
  return lines.join('\n');
}

/** Thư mục migration của checkout này, theo thứ tự tên. */
export function localMigrations(dir: URL = MIGRATIONS_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/** Dừng e2e sớm khi DB test không ở đúng migration của checkout, thay vì để spec lỗi lẻ tẻ vì thiếu cột hay bảng. */
export async function assertMigrationsMatch(databaseUrl: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const exists = await client.query<{ table: string | null }>(`SELECT to_regclass('_prisma_migrations')::text AS table`);
    const rows = exists.rows[0]?.table
      ? (
          await client.query<MigrationRow>(
            `SELECT migration_name AS name,
                    CASE WHEN rolled_back_at IS NOT NULL THEN 'rolled_back'
                         WHEN finished_at IS NULL THEN 'failed'
                         ELSE 'applied' END AS state
               FROM _prisma_migrations`,
          )
        ).rows
      : [];
    const mismatch = migrationMismatch(rows, localMigrations());
    if (mismatch) throw new Error(mismatch);
  } finally {
    await client.end();
  }
}

/**
 * Kiểm biến môi trường như `ConfigModule` của app (`.env` rồi `process.env` đè lên, cùng hàm `validate`); trả lời
 * lỗi nêu tên biến, hoặc `undefined` khi app khởi động được. Không có bước này, thiếu một biến bắt buộc làm mọi
 * spec lỗi lúc dựng app.
 */
export function environmentProblem(processEnv: Record<string, string | undefined>, envFile: Record<string, string>): string | undefined {
  try {
    validate({ ...envFile, ...processEnv });
    return undefined;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return `E2E dừng: biến môi trường của app thiếu hoặc sai. Sửa trong .env.test theo .env.test.example (app đọc thêm .env, .env.test thắng).\n${detail}`;
  }
}

/** Dừng e2e một lần, nêu tên biến, khi app sẽ không khởi động được vì biến môi trường. */
export function assertEnvironmentValid(): void {
  const envFile = existsSync('.env')
    ? Object.fromEntries(Object.entries(parseEnv(readFileSync('.env', 'utf8'))).filter((entry): entry is [string, string] => entry[1] !== undefined))
    : {};
  const problem = environmentProblem(process.env, envFile);
  if (problem) throw new Error(problem);
}

/** E2E ghi thẳng vào DB; chỉ chạy trên DB có tên kết thúc bằng `_test` để không bao giờ chạm DB dev. */
export function assertTestDatabase(databaseUrl: string | undefined): asserts databaseUrl is string {
  if (!databaseUrl) throw new Error('E2E cần DATABASE_URL: tạo .env.test từ .env.test.example.');
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  if (!name.endsWith('_test')) {
    throw new Error(`E2E từ chối chạy trên DB "${name}": tên DB phải kết thúc bằng "_test" (xem .env.test.example).`);
  }
}

/** Spec rate limit cần Redis thật; dừng sớm với lời nhắc thay vì để chúng lỗi lẻ tẻ giữa chừng. */
export function assertRedisReachable(redisUrl: string | undefined, timeoutMs = 2000): Promise<void> {
  if (!redisUrl) return Promise.reject(new Error('E2E cần REDIS_URL: tạo .env.test từ .env.test.example.'));
  const url = new URL(redisUrl);
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1');
  const port = Number(url.port || 6379);
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    const fail = (): void => {
      socket.destroy();
      reject(new Error(`E2E không kết nối được Redis tại ${url.host || host}: chạy \`docker compose up -d redis\`.`));
    };
    socket.setTimeout(timeoutMs, fail);
    socket.once('error', fail);
    socket.once('connect', () => {
      socket.end();
      resolve();
    });
  });
}

/** Mỗi lần chạy e2e bắt đầu với file ghi nhận operation trống. */
export default async function setup(): Promise<void> {
  const databaseUrl = process.env['DATABASE_URL'];
  assertTestDatabase(databaseUrl);
  assertEnvironmentValid();
  await assertRedisReachable(process.env['REDIS_URL']);
  await assertMigrationsMatch(databaseUrl);
  rmSync(CONTRACT_OPERATIONS_FILE, { force: true });
}
