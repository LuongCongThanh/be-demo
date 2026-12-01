import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Thư mục gốc repo; file ghi nhận nằm ngoài `src/` và bị `.gitignore`. */
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const CONTRACT_OPERATIONS_FILE = join(REPO_ROOT, '.e2e-contract/operations.jsonl');

/**
 * Ghi lại từng operation mà e2e thực sự gọi: `{ method, route, status }` một dòng JSON.
 * `route` là mẫu route Express (`/api/v1/cart/items/:itemId`), nên request đi qua helper cũng được tính.
 * Gọi trước `app.init()`. Request không khớp route nào thì bỏ qua.
 */
export function recordContractOperations(app: INestApplication): void {
  mkdirSync(dirname(CONTRACT_OPERATIONS_FILE), { recursive: true });
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.on('finish', () => {
      const route = (req.route as { path?: unknown } | undefined)?.path;
      if (typeof route !== 'string') return;
      const line = JSON.stringify({ method: req.method.toLowerCase(), route, status: res.statusCode });
      appendFileSync(CONTRACT_OPERATIONS_FILE, `${line}\n`);
    });
    next();
  });
}
