# Local e2e: empty `FRONTEND_URL` / `CMS_URL` in `.env` breaks auth mail links

**Symptom:** `npm run test:e2e` fails about 27 tests in `test/shared/auth/*` with `TypeError: Invalid URL` on `new URL(mail.to(email)[0].link)`.

**Cause:** `vitest.config.e2e.ts` loads `.env.test`, but Nest `ConfigModule` also reads `.env`. A local `.env` with `FRONTEND_URL=` and `CMS_URL=` (empty) gives `''`, which beats the default in `EmailLinkService` (`config.get(key, default)` only falls back on `undefined`), so the link is relative. CI has no `.env`, so CI is green.

**Do:** run e2e with valid values in the shell, without editing `.env`:

```bash
set -a && . ./.env.test && set +a
FRONTEND_URL=http://localhost:3000 CMS_URL=http://localhost:3001 npm run test:e2e
```

Found in ticket 119 (2026-12-14).
