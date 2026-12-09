import { rmSync } from 'node:fs';
import { CONTRACT_OPERATIONS_FILE } from './contract-operation-recorder.js';

/** E2E ghi thẳng vào DB; chỉ chạy trên DB có tên kết thúc bằng `_test` để không bao giờ chạm DB dev. */
export function assertTestDatabase(databaseUrl: string | undefined): void {
  if (!databaseUrl) throw new Error('E2E cần DATABASE_URL: tạo .env.test từ .env.test.example.');
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  if (!name.endsWith('_test')) {
    throw new Error(`E2E từ chối chạy trên DB "${name}": tên DB phải kết thúc bằng "_test" (xem .env.test.example).`);
  }
}

/** Mỗi lần chạy e2e bắt đầu với file ghi nhận operation trống. */
export default function setup(): void {
  assertTestDatabase(process.env['DATABASE_URL']);
  rmSync(CONTRACT_OPERATIONS_FILE, { force: true });
}
