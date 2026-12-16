// Dùng chung cho các spec của scripts/ có chạy bash hoặc git.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { resolveBash } = createRequire(import.meta.url)('./hooks/run-hook.cjs') as { resolveBash: () => string | null };
export const bash = resolveBash() ?? 'bash';

/** Biến môi trường không có `GIT_*` (git hook đặt GIT_DIR) và `GITHUB_*` (CI đặt sẵn các biến đang được test). */
export const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GIT_|GITHUB_)/.test(key)));

/** Chạy git trong một repo tạm, với danh tính giả và không ký commit. */
export function gitIn(cwd: string, ...args: string[]): void {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false'];
  const result = spawnSync('git', [...identity, ...args], { cwd, encoding: 'utf8', env: cleanEnv });
  if (result.status !== 0) throw new Error(result.stderr);
}

/** Body PR ngắn nhất mà git-policy chấp nhận cho type `chore`. */
export const VALID_CHORE_BODY = `# Pull Request

## 1. Type

- [x] chore

## 2. Summary

- **Thay đổi:** sửa script.

## 5. Verification

- [x] Code review: không có phát hiện
`;
