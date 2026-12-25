import { createServer, type AddressInfo, type Server } from 'node:net';
import {
  assertRedisReachable,
  assertTestDatabase,
  environmentProblem,
  localMigrations,
  migrationMismatch,
  type MigrationRow,
  type MigrationState,
} from './e2e-global-setup.js';

describe('migrationMismatch', () => {
  const local = ['20261201000000_a', '20261202000000_b'];
  const rows = (state: MigrationState, ...names: string[]): MigrationRow[] => names.map((name) => ({ name, state }));

  it('nhận khi DB đã chạy đúng các migration của checkout', () => {
    expect(migrationMismatch(rows('applied', ...local), local)).toBeUndefined();
  });

  it('chỉ thiếu migration: nhắc script đồng bộ không reset', () => {
    const message = migrationMismatch(rows('applied', '20261201000000_a'), local);
    expect(message).toMatch(/chưa chạy: 20261202000000_b/);
    expect(message).toMatch(/Sửa: bash scripts\/test-db-sync\.sh$/);
  });

  it('migration đã chạy mà checkout không có (đổi tên sau rebase): nhắc reset và hỏi người dùng', () => {
    const message = migrationMismatch(rows('applied', ...local, '20261203000000_old_name'), local);
    expect(message).toMatch(/chỉ có ở DB: 20261203000000_old_name/);
    expect(message).toMatch(/test-db-sync\.sh --reset .*hỏi người dùng/);
  });

  it('migration chạy lỗi thì phải reset, kể cả khi checkout không có nó', () => {
    const message = migrationMismatch([...rows('applied', ...local), ...rows('failed', '20261203000000_gone')], local);
    expect(message).toMatch(/chạy lỗi: 20261203000000_gone/);
    expect(message).toMatch(/--reset/);
  });

  it('migration đã rolled back chỉ cần chạy lại, không reset', () => {
    const message = migrationMismatch([...rows('applied', '20261201000000_a'), ...rows('rolled_back', '20261202000000_b')], local);
    expect(message).toMatch(/chưa chạy: 20261202000000_b/);
    expect(message).not.toMatch(/--reset/);
  });

  it('một dòng lỗi hay rolled back đã được chạy lại sau đó thì tính là đã chạy', () => {
    const history = [...rows('failed', '20261202000000_b'), ...rows('rolled_back', '20261202000000_b'), ...rows('applied', ...local)];
    expect(migrationMismatch(history, local)).toBeUndefined();
  });
});

describe('localMigrations', () => {
  it('đọc thư mục migration của checkout, bỏ migration_lock.toml', () => {
    const names = localMigrations();
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((name) => /^\d{14}_/.test(name))).toBe(true);
  });
});

describe('environmentProblem', () => {
  const required = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/be_demo_test',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    PII_HMAC_SECRET: 'p'.repeat(32),
    ADMIN_BOOTSTRAP_EMAIL: 'admin@example.com',
    ADMIN_BOOTSTRAP_PASSWORD: 'Abcde@123456789',
    PRIVACY_POLICY_VERSION: '2026-12-01',
    REDIS_URL: 'redis://localhost:6379',
  };
  const { PII_HMAC_SECRET, ...withoutPiiSecret } = required;

  it('nhận khi đủ biến bắt buộc', () => {
    expect(environmentProblem(required, {})).toBeUndefined();
  });

  it('thiếu biến bắt buộc: nêu tên biến và nhắc .env.test', () => {
    const message = environmentProblem(withoutPiiSecret, {});
    expect(message).toMatch(/PII_HMAC_SECRET/);
    expect(message).toMatch(/\.env\.test\.example/);
  });

  it('biến chỉ có ở .env vẫn tính, như ConfigModule của app', () => {
    expect(environmentProblem(withoutPiiSecret, { PII_HMAC_SECRET })).toBeUndefined();
  });

  it('process.env thắng .env, như ConfigModule của app', () => {
    expect(environmentProblem({ ...required, PII_HMAC_SECRET: 'short' }, { PII_HMAC_SECRET })).toMatch(/PII_HMAC_SECRET/);
  });
});

describe('assertTestDatabase', () => {
  it('nhận DB có tên kết thúc bằng _test', () => {
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_demo_test')).not.toThrow();
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_demo_test?schema=public')).not.toThrow();
  });

  it('từ chối DB dev và DB có "_test" ở giữa tên', () => {
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/nestjs_demo')).toThrow(/nestjs_demo/);
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_test_demo')).toThrow(/be_test_demo/);
  });

  it('từ chối khi thiếu DATABASE_URL', () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/DATABASE_URL/);
  });
});

describe('assertRedisReachable', () => {
  async function listen(): Promise<{ server: Server; port: number }> {
    const server = createServer().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    return { server, port: (server.address() as AddressInfo).port };
  }
  const close = (server: Server): Promise<unknown> => new Promise((resolve) => server.close(resolve));

  it('nhận khi có tiến trình nghe ở cổng của REDIS_URL', async () => {
    const { server, port } = await listen();
    await expect(assertRedisReachable(`redis://127.0.0.1:${port}`)).resolves.toBeUndefined();
    await close(server);
  });

  it('từ chối khi Redis không chạy và nhắc lệnh khởi động', async () => {
    const { server, port } = await listen();
    await close(server);
    await expect(assertRedisReachable(`redis://127.0.0.1:${port}`)).rejects.toThrow(/docker compose up -d redis/);
  });

  it('từ chối khi thiếu REDIS_URL', async () => {
    await expect(assertRedisReachable(undefined)).rejects.toThrow(/REDIS_URL/);
  });
});
