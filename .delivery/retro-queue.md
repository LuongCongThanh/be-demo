# Retro queue

## 76-drop-one-primary-per-product-index (2026-12-17, lite, 1 slice)
- An AC proved by a command (prisma migrate diff) had no verify-gate step, so check-ac-trace stayed red; three tries to guess the evidence-map syntax (key is `step:<name>`, value is the AC).
- Fix: migrate-drift is now a required verify script; phases/2-plan.md step 6 could show the `{ "step:<name>": "<AC>" }` shape explicitly (base skill).

## 120-default-category-tree-seed (2026-12-17, lite, 1 slice)
- Review round 1 caught a seed fake that ignored `update`, so the "Admin category untouched" test proved nothing; fixed by applying `update` in the fake.
- Shortest fix: in-memory fakes of Prisma upsert must apply `update` to found rows (worth a gotcha for seed tests).

## 79-garment-type-fit-gender-size-charts (2026-12-17, full, 2 slices)
- Two sessions delivered S1 in parallel on the same branch name; the local copy migrated the shared e2e DB (`nestjs_demo_test`) and regenerated the Prisma client, so PR #317's e2e went 500 until the DB was hand-reverted.
- `dt set-state --set 'slices[0].status=done'` writes a literal `slices[0]` key and reports SET OK; slice fields needed a node script (base skill: support index paths or reject them).
- `check-test-design` maps the plan E2E column only to `mocked-e2e`; supertest specs belong in the Unit/component column (cost 4 tries; worth a gotcha in this repo).
- Gate `script:migrate-drift` reads `.env` (dev DB, lagging) instead of `.env.test`, so it is red on every ticket; fix the project script to load the test DB URL.

## 80-product-offerings-publish-rule (2026-12-18, full, 3 slices)
- `check-test-design` rejected the E2E column again (same trap as 79): supertest specs go in the Unit/component column; still no gotcha for it, so it cost several tries.
- The user split the ticket mid-run; `transition-state` refuses verify while a slice is open, so AC12 had to be marked `removed (PR sau)` in the spec by hand. Base skill: support deferring an AC/slice to a later PR.
- `check-staged` blocks on pre-existing `it.skip` lines of a test file the ticket touched (tasks 70, 72), with no way to accept them; the user had to approve committing past it.
- Pre-commit failed once: a new `scripts/*.ts` audit must be listed in `APP_SCRIPT` of `scripts/git-policy.mjs`; worth a gotcha next to the audit-script pattern.
- zsh does not word-split `$VAR` file lists, so a vitest run found no files and wrote an empty JSON report; use `${=VAR}` or arrays.

## 81-fabrics-and-style-options (2026-12-19, full, 3 slices)
- Plan hit its 8192-char cap after every unplanned file (image DTOs, product-fabric port, bespoke-options, 01-system.md, .prettierignore); each cost a trim + re-run of check-scope.
- `format:check` (`prettier --check .`) scans `tools/*/target/`: its `.gitignore` is nested, Prettier reads only the root one; fixed in `.prettierignore`.
- `collect-evidence` reported "test file not found" for titles with `/` (`g/m`); rename titles instead of debugging.
- Spec review caught a READ COMMITTED race: the fabric hide's `FOR UPDATE ... WHERE status='ACTIVE'` never waits on a DRAFT being published; lock the counted rows (FOR SHARE) on the publish side.
- `git stash` with `git add -N` files fails silently mid-command and a following `pop` hits an unrelated stash; use a file copy to toggle code for a red-proof run.

## 83-suits (2026-12-19, full, 3 slices)
- start-run with key "83" failed; the KEY is the ticket file slug "83-suits" — derive it from the file name first.
- Final gate migrate-drift read the dev DATABASE_URL; export `.env.test` (`set -a && . ./.env.test && set +a`) before `dt` gates.
- Two DTO files importing each other gave "Class extends value undefined" at e2e boot; keep nested response DTOs in one file.
- Full e2e failed on rate-limit specs until Redis was started (`docker compose up -d redis`); products.e2e cleanup order leaked rows into be_demo_test.
- Adding a mandatory port to a service broke existing mocked specs (suitComponent/suitComponents); grep mocks of the changed repository before the slice gate.

## 122-storefront-offering-listing (2026-12-20, full, 2 slices)
- check-test-design rejected rule traits without a unit layer; SQL-only rules needed a SQL-builder spec to satisfy it.
- evidence-map keys must be full test titles; titles containing `/` are read as file paths and FAIL with "test file not found".
- `openapi:write` failed once on a stale `dist/`; rerunning (nest build) fixed it.
- Spec review found two AC branches with data set up but no assertion on the readyToWear block; assert every planned branch.
