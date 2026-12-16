# 57-lint-module-boundary-rules: Lint chặn truy cập users ngoài auth/user-profile và utils/ import cửa HTTP hoặc data/ (gộp 109) — Spec

| | |
| --- | --- |
| Ticket | [57-lint-module-boundary-rules](../../../docs/supporting/plan/tasks/done/57-lint-module-boundary-rules.md) |
| Linked docs | [ADR 0023](../../../docs/canonical/adr/0023-split-identity-into-auth-and-user-profile.md), [ADR 0029](../../../docs/canonical/adr/0029-module-helper-files-grouped-by-kind.md) luật 4 (Ticket sửa chúng, nên không chụp làm nguồn) |
| API contract | `docs/openapi/openapi.json` (không được đổi) |
| External status | — |

## 1. What the ticket does

Thêm hai kiểm tra máy cho ranh giới module: (1) code ngoài `auth` và `user-profile` gọi Prisma `user` hoặc SQL thô trên `users` thì fail; (2) file trong `utils/` của một module import `api/`, `admin/`, `storefront/` hoặc `data/` của chính module thì `npm run lint` báo lỗi (luật 4 của ADR 0029, từ Ticket 109). Không dời code, không đổi hành vi hay Swagger. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Code ngoài `src/modules/auth` và `src/modules/user-profile` gọi Prisma `user` hoặc SQL thô trên `users` thì fail; ngoại lệ `prisma/seed.ts`; có test bắt được vi phạm | local | — | Luật R17 trong `scripts/check-conventions.ts` (`npm run conventions:check`, đã chạy trong CI) + test | `scripts/` | — |
| AC02 | Ranh giới cột `auth`/`user-profile` vẫn giữ bằng review; ghi giới hạn trong comment của luật và `## Kết quả` | local | — | Comment ở R17, dòng trong `## Kết quả`, ADR 0023 mục Hệ quả | `scripts/`, docs | — |
| AC03 | Không chuyển code; hành vi và Swagger không đổi | local | — | Không sửa `src/`; `swagger:check` và openapi không đổi | toàn repo | — |
| AC04 | `src/modules/<m>/utils/*.ts` import `api/`, `admin/`, `storefront/` hoặc `data/` của chính module thì `npm run lint` báo lỗi | local | — | Luật 8 trong `scripts/generate-oxlint-boundaries.ts`, sinh lại `oxlint.json`, probe trong `boundaries.spec.ts` | `scripts/`, `oxlint.json` | — |
| AC05 | `utils/` import `models/`, `services/contracts/` và hạ tầng dùng chung vẫn đạt | local | — | Probe cho phép | `scripts/oxlint-boundaries/` | — |
| AC06 | `npm run lint:boundaries:check` và `npm run lint` đạt trên `dev` | local | — | Chạy hai lệnh trên nhánh | toàn repo | — |
| AC07 | ADR 0029 mục Trạng thái triển khai bỏ dòng "Lint chưa kiểm luật 4" | local | — | Sửa ADR 0029 | docs | — |

To code: AC01–AC07. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| — | không đổi | — | AC03 |

New errors to handle: —.

## 4. Screens / modules

- Hôm nay (đối chiếu 2026-12-15): ngoài `auth`/`user-profile` không file `src/` nào gọi `.user.<hàm Prisma>(` hay SQL thô trên `users` (chỉ comment trong `src/generated/`). `prisma/seed-admin.ts` (helper của `seed.ts`) gọi `transaction.user.*` 4 chỗ (Q1).
- `utils/` hôm nay chỉ có ở `src/modules/auth/utils/` (4 file); import của chúng: `models/`, `services/contracts/`, `utils/`, `#src/common/errors`, `@nestjs/*`, `express`, `ms`: đều hợp lệ theo luật 4.
- `oxlint` không có luật bắt truy cập property `tx.user`; `no-restricted-imports` chỉ bắt import (Q2).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | `prisma/seed-admin.ts` (helper của seed.ts) ghi `users`; Ticket chỉ miễn `prisma/seed.ts` | miễn cả seed-admin.ts / chỉ seed.ts (phải dời code, trái AC03) | Miễn `prisma/seed.ts` và `prisma/seed-admin.ts`: cùng một bước seed | Miễn prisma/seed.ts và prisma/seed-admin.ts | user G1, 2026-12-16 | no |
| Q2 | AC01 | Đặt luật ở oxlint hay script | oxlint / `check-conventions.ts` | Script R17: oxlint không bắt được truy cập property `tx.user` | Script R17 trong `conventions:check` | default: AC01 cho phép "lint hoặc test" | no |
| Q3 | AC01 | File test có bị quét không | quét / bỏ `*.spec.ts`, `test/` | Bỏ: luật nhắm code chạy thật; e2e phải dựng Tài khoản | Quét `src/**`, `prisma/**/*.ts`; bỏ `*.spec.ts`, `src/generated/` | default: AC01 "code ngoài src/modules/auth" | no |
| Q4 | AC02 | Quan hệ Prisma (`include: { user }`, `connect`) không bị bắt | bắt / ghi giới hạn | Ghi giới hạn cùng chỗ với ranh giới cột | Ghi giới hạn | default: Ngoài phạm vi "Lint theo cột" | no |
| Q5 | AC04 | Số luật trong generator | dùng số ADR (4) / số tiếp theo (8) | Luật 8 (generator đã có luật 4 cho surface); thông điệp nêu ADR 0029 luật 4 | Luật 8 | default: Ticket "Không đổi các luật biên hiện có" | no |
| Q6 | AC07 | Câu cũ "chưa có lint" còn ở ADR 0029 Hệ quả, ADR 0023 Hệ quả, conventions §9 | chỉ dòng AC07 / sửa mọi câu sai sau Ticket | Sửa mọi câu thành sai sau Ticket, giữ ý ranh giới cột vẫn bằng review | Sửa mọi câu thành sai: ADR 0029 (2 chỗ), ADR 0023 Hệ quả, §9, README Phase 0 | user G1, 2026-12-16 | no |
| Q7 | — | Nhánh | nhánh mới từ dev | `chore/57-lint-module-boundary-rules` | Nhánh mới từ dev | user, 2026-12-15 | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: full — xem plan.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
