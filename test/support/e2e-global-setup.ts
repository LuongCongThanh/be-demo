import { rmSync } from 'node:fs';
import { connect } from 'node:net';
import { CONTRACT_OPERATIONS_FILE } from './contract-operation-recorder.js';

/** E2E ghi thẳng vào DB; chỉ chạy trên DB có tên kết thúc bằng `_test` để không bao giờ chạm DB dev. */
export function assertTestDatabase(databaseUrl: string | undefined): void {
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
  assertTestDatabase(process.env['DATABASE_URL']);
  await assertRedisReachable(process.env['REDIS_URL']);
  rmSync(CONTRACT_OPERATIONS_FILE, { force: true });
}
