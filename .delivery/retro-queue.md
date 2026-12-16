# Retro queue

## 76-drop-one-primary-per-product-index (2026-12-17, lite, 1 slice)
- An AC proved by a command (prisma migrate diff) had no verify-gate step, so check-ac-trace stayed red; three tries to guess the evidence-map syntax (key is `step:<name>`, value is the AC).
- Fix: migrate-drift is now a required verify script; phases/2-plan.md step 6 could show the `{ "step:<name>": "<AC>" }` shape explicitly (base skill).

## 120-default-category-tree-seed (2026-12-17, lite, 1 slice)
- Review round 1 caught a seed fake that ignored `update`, so the "Admin category untouched" test proved nothing; fixed by applying `update` in the fake.
- Shortest fix: in-memory fakes of Prisma upsert must apply `update` to found rows (worth a gotcha for seed tests).
