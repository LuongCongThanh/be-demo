import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

// Local runs read .env.test (copy of .env.test.example) so e2e never picks up the dev DATABASE_URL
// from .env. Variables already set (CI) win: loadEnvFile does not override them.
if (existsSync('.env.test')) process.loadEnvFile('.env.test');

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
    include: ['**/*.e2e-spec.ts'],
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
    // Xoá file ghi nhận operation của lần chạy trước (`npm run e2e:contract-report`).
    globalSetup: ['./test/support/e2e-global-setup.ts'],
    // E2E specs share one PostgreSQL database and mutate global locale state.
    fileParallelism: false,
    // One Google client id locally and in CI; the Google ID token check itself is stubbed per spec.
    // GHN webhook secret: the callback specs send it in the x-ghn-webhook-secret header.
    env: { GOOGLE_CLIENT_ID: 'e2e-google-client-id', GHN_WEBHOOK_SECRET: 'e2e-ghn-webhook-secret' },
  },
});
