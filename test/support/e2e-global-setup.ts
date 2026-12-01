import { rmSync } from 'node:fs';
import { CONTRACT_OPERATIONS_FILE } from './contract-operation-recorder.js';

/** Mỗi lần chạy e2e bắt đầu với file ghi nhận operation trống. */
export default function setup(): void {
  rmSync(CONTRACT_OPERATIONS_FILE, { force: true });
}
