# 57-lint-module-boundary-rules: Report — results, evidence, review

| | |
| --- | --- |
| Ticket | [57-lint-module-boundary-rules](../../../docs/supporting/plan/tasks/done/57-lint-module-boundary-rules.md) — Lint chặn truy cập users ngoài auth/user-profile và utils/ import cửa HTTP hoặc data/ (gộp 109) |
| Code | `chore/57-lint-module-boundary-rules` — commits: `git log --oneline --grep "57"` |
| Date | 2026-12-16 |
| Mode | full (slices S1, S2) |
| Results | unit 87/87 (2 file spec của ticket) · e2e — · real API — |

## 1. Summary

AC01–AC07 đạt. R17 trong `npm run conventions:check` báo lỗi khi code ngoài `auth`/`user-profile` gọi delegate `user` của Prisma hoặc SQL thô trên `users` (miễn `prisma/seed.ts`, `prisma/seed-admin.ts`, file spec, `src/generated/`). Luật 8 của generator oxlint chặn `utils/` import `api/`, `admin/`, `storefront/`, `data/` của chính scope. Repo hôm nay không vi phạm luật nào; `src/` và OpenAPI không đổi. Ranh giới cột và truy cập qua quan hệ vẫn giữ bằng review.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | R17 chặn Prisma `user`/SQL `users` ngoài auth, user-profile | `scripts/check-conventions.spec.ts`, TC-BOUND-001..003 | fixture tạm | ✅ | `evidence/57-lint-module-boundary-rules/e2e/AC01/` |
| AC02 | Giới hạn cột và quan hệ ghi trong comment và docs | `scripts/check-conventions.spec.ts`, TC-BOUND-004 | fixture tạm | ✅ | `evidence/57-lint-module-boundary-rules/e2e/AC02/` |
| AC03 | Không chuyển code; hành vi, Swagger không đổi | `scripts/check-conventions.spec.ts`, TC-BOUND-009 | repo thật | ✅ | `evidence/57-lint-module-boundary-rules/e2e/AC03/`, `.delivery/57-lint-module-boundary-rules/logs/ac03-ac06.log` |
| AC04 | `utils/` import api/admin/storefront/data của chính scope → lint lỗi | `scripts/oxlint-boundaries/boundaries.spec.ts`, TC-BOUND-005 | fixture tạm | ✅ | `evidence/57-lint-module-boundary-rules/e2e/AC04/` |
| AC05 | `utils/` import models, contracts, hạ tầng vẫn đạt | `scripts/oxlint-boundaries/boundaries.spec.ts`, TC-BOUND-006, 007 | fixture tạm | ✅ | `evidence/57-lint-module-boundary-rules/e2e/AC05/` |
| AC06 | `lint:boundaries:check`, `lint` đạt | TC-BOUND-008 | repo thật | ✅ | `.delivery/57-lint-module-boundary-rules/logs/ac03-ac06.log` |
| AC07 | ADR 0029 bỏ dòng "Lint chưa kiểm luật 4" | TC-BOUND-010 | — | ✅ | `.delivery/57-lint-module-boundary-rules/logs/ac03-ac06.log` |

Evidence index: `evidence/57-lint-module-boundary-rules/INDEX.md`. Look first: `scripts/check-conventions.ts` (R17), `scripts/generate-oxlint-boundaries.ts` (`utilsRules`).

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | judgement | `scripts/check-conventions.ts` (R17) | Regex SQL bắt cả comment (`// update users …`) | — (độ đúng) | fixed: bỏ comment trước khi quét, giữ số dòng |
| S2 | judgement | `scripts/check-conventions.ts` (R17) | Lọt `TRUNCATE users`, `"public"."users"`, `.user?.m(`, `['user'].m(` | — (độ đúng) | fixed + test TC-BOUND-001/002 |
| S3 | nit | `scripts/check-conventions.ts` (R17) | Bảng pattern trong vòng lặp sâu 4; sort bằng `split(': ').at(-1)!` | smell: Message Chains | fixed: `USERS_PATTERNS`, sort theo {rel, line} |
| S4 | nit | `scripts/generate-oxlint-boundaries.ts` | `catalog/utils/` ở gốc module không có Luật 8 | ADR 0029 luật 1 (`utils/` theo feature của catalog) | reported: ADR không cho thư mục này |
| S5 | nit | `scripts/generate-oxlint-boundaries.ts` | ADR 0029 luật 4 chỉ cho `utils/` import `models/`, `services/contracts/`; lint chỉ cấm 4 thư mục | AC04 nêu đúng 4 thư mục | reported |
| S6 | nit | `scripts/oxlint-boundaries/boundaries.spec.ts` | TC-BOUND-005 dùng cho hai `it.each` | smell: Mysterious Name | reported |
| S7 | nit | `scripts/check-conventions.ts:9`, `boundaries.spec.ts` `lint()` | Refactor `filesUnder` (nested ternary) và tách `diagnosticTag()` (complexity 31) | readability lint, chỉ báo khi gate lint file ticket sửa | kept: lỗi lint có từ trước trên dòng ticket chạm |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `docs/canonical/architecture/modules/auth.md:184` | Còn câu "chưa có luật lint" sau Ticket | Q6 "sửa mọi câu thành sai" | fixed |
| P2 | missing | file Ticket | `## Kết quả` chưa ghi giới hạn cột | AC02 "ghi rõ … trong `## Kết quả`" | fixed ở commit đóng Ticket |
| P3 | possibly wrong | `scripts/check-conventions.ts` | Destructure `const { user } = tx` không bị bắt | AC01 "gọi Prisma `user`" | fixed: ghi giới hạn + TC-BOUND-004 |
| P4 | nit | evidence | AC06/AC07 là kết quả lệnh, INDEX ghi kind e2e | AC06, AC07 | reported: `logs/command-checks.json` từ lần chạy thật |
| P5 | nit | TC-BOUND-009 | Chỉ phủ "không vi phạm"; Swagger không đổi kiểm bằng `swagger:check` và diff `src/` rỗng | AC03 | reported: `logs/ac03-ac06.log` |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-BOUND-001..003: chuỗi lỗi R17 cụ thể kèm file:dòng; ngoại lệ và comment không báo | đủ | |
| AC02 | TC-BOUND-004: quan hệ và destructure không báo (giới hạn có thật) | đủ | Comment luật + `## Kết quả` |
| AC03 | TC-BOUND-009 + `swagger:check`, diff `src/` rỗng | đủ | |
| AC04 | TC-BOUND-005: 4 thư mục × module thường và feature → L8 | đủ | |
| AC05 | TC-BOUND-006, 007 | đủ | |
| AC06 | TC-BOUND-008 (lệnh) | đủ | |
| AC07 | TC-BOUND-010 (grep) | đủ | |

### 4.4 Scope

`check-scope.mjs`: SCOPE OK. Shared file `oxlint.json` (sinh): chỉ thêm override `utils/**`; `npm run lint` toàn repo đạt. Thêm `docs/canonical/architecture/modules/auth.md` vào plan (P1).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | `npm run lint` chỉ quét `src/` và `test/`; `scripts/*.ts` chỉ được lint khi gate truyền file. Hàm `lint()` trong `boundaries.spec.ts` vượt `complexity` từ trước, đã tách `diagnosticTag()` vì ticket sửa file này | thấp | dev |
| 2 | R17 dựa trên regex: tên biến khác `.user` (ví dụ `tx['user']`) hoặc truy cập qua quan hệ lọt qua | thấp | review |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
npx vitest run scripts/check-conventions.spec.ts scripts/oxlint-boundaries/boundaries.spec.ts
npm run conventions:check && npm run lint:boundaries:check && npm run lint
```
