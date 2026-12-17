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
