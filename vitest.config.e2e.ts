import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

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
    // Xoá file ghi nhận operation của lần chạy trước (`npm run e2e:contract-report`).
    globalSetup: ['./test/support/e2e-global-setup.ts'],
    // E2E specs share one PostgreSQL database and mutate global locale state.
    fileParallelism: false,
    // One Google client id locally and in CI; the Google ID token check itself is stubbed per spec.
    env: { GOOGLE_CLIENT_ID: 'e2e-google-client-id' },
  },
});
