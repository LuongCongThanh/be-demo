# Retro queue

## 118-category-tree-leaf-only (2026-12-14, full, 2 slices)

- `format:check` (`prettier --check .`) went red twice: Windows `core.autocrlf=true` gives CRLF working copies, and `.delivery/` was not prettier-ignored, so source snapshots (sha-pinned) and capped docs failed it; Prettier table padding then pushed spec/plan over the 8 KB cap.
- Fix: onboarding adds `.delivery/` to `.prettierignore` and notes that local `format:check` is CRLF-noisy on Windows; never run `prettier --write` on ticket docs.
- `collect-evidence.mjs` reads only Playwright JSON with the TC id at the start of the title; this Vitest project needed a converter, and the project rule "test title starts with the rule code (BR-…)" conflicts with it. Fix: accept Vitest JSON and a `[TC-…]` anywhere in the title.
- First commit failed commitlint `body-max-line-length` 100; then lint-staged could not restore the EOL-only unstaged `oxlint.json`. Fix: wrap `commit-msg.txt` at 100 and leave no unstaged files before committing.

## 119-migrate-all-modules-to-plain-layout (2026-12-14, full, 3 slices)
- check-scope only accepts file names, so a 214-file mass move went red; needed a user decision to list files in state.userRequested. A folder-glob or rename-aware mode would avoid it.
- Moving specs into services/ tripped lint rule 2 and a hidden R7 file-name rule (contracts/*.client.ts); both surfaced only at lint/final gate — run conventions:check and lint right after the first git mv batch.
- set-state paths use slice ids (slices.S1.status), not slices[0]; the bracket form silently created junk keys.
- Local e2e red (27 auth tests) came from empty FRONTEND_URL/CMS_URL in .env, not the diff; cost one diagnosis loop (gotcha written).

## 107-shared-rate-limit-store (2026-12-15, full, 2 slices)
- Plan named `src/infrastructure/redis/*` with a Symbol token before reading `.claude/rules/module-architecture.md` (ports are abstract classes, no Symbol tokens); redesign mid-slice turned check-scope red. Fix: read the module rules before writing plan section 1.
- The Redis Lua script used a fixed window while @nestjs/throttler's in-memory storage slides per hit; only the Spec review caught it. Fix: read the library's own storage before writing a replacement adapter.
- Repeated from 119: local e2e red on empty `FRONTEND_URL` and commitlint body > 100 chars; the gotcha existed but phase 3 never opened `.delivery/gotchas/`. Fix: start-run should print the gotcha files to READ.
- check-staged blocked `.env.example` (default secretPaths `.env.*`); fixed by listing real env files in `delivery.config.json` guards.secretPaths.

## 101-back-office-customers (2026-12-15, full, 2 slices)
- slice-gate never runs e2e (capability `e2e` off, `--specs` ignored), so S1/S2/verify gates were GREEN without the ticket's API tests; e2e ran by hand every time. Fix: run `commands.e2eSpecs` for `--specs` even when the Playwright capability is off.
- Repeated from 107: collect-evidence needed a Vitest→Playwright JSON converter, and `TC-X (ACnn): …` titles did not match its `^TC-…[:\]]` id regex. Fix: accept Vitest JSON and an id anywhere at the start of the title.
- Spec review caught disable/enable reusing `findOneCustomer`, which fired the access-log port; the S2 brief said only "same as GET :id". Fix: when a read has a side effect (audit, access log), say in the plan which callers must not trigger it.
- Plan cap 8 KB hit three times (initial, fix round, ship); ticket file had to be named by path for check-scope. Fix: plan names the ticket file path in its AC08-style docs row from the start.
- Local `.playwright-mcp/` (git-ignored by its own nested `.gitignore`) made `prettier --check .` red; needed a user decision. Fix: add `.playwright-mcp/` to `.prettierignore`.
