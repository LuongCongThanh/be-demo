import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // `#src/*` (package.json "imports") points at ./dist for Node at runtime.
  // Tests must load ./src instead, otherwise they run against stale build
  // output and NestJS DI sees two copies of the same class.
  resolve: {
    alias: [{ find: /^#src\/(.*)$/, replacement: fileURLToPath(new URL('./src/$1', import.meta.url)) }],
  },
  test: {
    globals: true,
    root: './',
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
    // `npm run test` runs `app`; `npm run test:scripts` runs `scripts` (repository tooling, slow because it spawns processes).
    // Without --project both run, so `npx vitest run <file>` works for any spec.
    projects: [
      { test: { name: 'app', include: ['**/*.spec.ts'], exclude: ['scripts/**'] } },
      // Mỗi test chạy vài tiến trình bash, git hoặc node: quá hạn mặc định 5 giây khi máy Windows tải nặng.
      { test: { name: 'scripts', include: ['scripts/**/*.spec.ts'], testTimeout: 30_000, hookTimeout: 30_000 } },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: ['src/generated/**', 'src/main.ts'],
      // Sàn chống tụt, không phải mục tiêu (docs/canonical/testing/quality-gates.md). Chỉ tăng khi số thực
      // tế đã vượt ổn định; không hạ.
      thresholds: {
        lines: 50,
        statements: 50,
        branches: 45,
        functions: 45,
        'src/modules/**/models/**': { lines: 75, branches: 50 },
        'src/modules/**/services/**': { lines: 65, branches: 45 },
      },
    },
  },
});
