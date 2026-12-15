# 119-migrate-all-modules-to-plain-layout: Report — results, evidence, review

|         |                                                                                                                                        |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Ticket  | [119-migrate-all-modules-to-plain-layout](../../../docs/supporting/plan/tasks/todo/119-migrate-all-modules-to-plain-layout.md) — Chuyển mọi module còn lại sang bố cục thư mục của auth trong một lần |
| Code    | `docs/119-module-layout-migration-plan` — commits: `git log --oneline --grep "119"`                                                     |
| Date    | 2026-12-14                                                                                                                             |
| Mode    | full (S1 dời file, S2 lint generator, S3 tài liệu + kiểm)                                                                              |
| Results | unit 796/796 · e2e 375/375 (6 skip có sẵn) · real API —                                                                                |

## 1. Summary

Cả 6 AC đạt. 160 file của 7 module dời bằng `git mv` theo cây của Ticket; trong `src/` diff ngoài đổi tên chỉ có dòng import (kiểm bằng máy). Lint generator chỉ còn tên mới và báo lỗi, thoát mã 1 khi có thư mục tên cũ. `npm test` 796 = 789 trên HEAD + 7 probe mới; OpenAPI không đổi. Hai chỗ lệch Ticket đã được user duyệt: Q5 (spec trong `services/` được import adapter) và Q7 (`payment-gateway.client.ts` → `payment-gateway.port.ts`, giữ class).

## 2. Results per AC

| AC   | Short text                                                     | Tests                                     | Data           | Result | Evidence                                                              |
| ---- | -------------------------------------------------------------- | ----------------------------------------- | -------------- | ------ | --------------------------------------------------------------------- |
| AC01 | Không còn thư mục tên cũ, cây khớp Ticket                      | TC-LAYOUT-001, 002, 009                   | `be_demo_test` | ✅     | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC01/` |
| AC02 | decorator/mapper/fake đúng thư mục                             | TC-LAYOUT-003                             | —              | ✅     | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC02/` |
| AC03 | chia `payment/data`, `category/data`; làm phẳng `category/models` | TC-LAYOUT-004                          | —              | ✅     | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC03/` |
| AC04 | Generator bỏ tên cũ, báo lỗi khi có thư mục tên cũ             | `scripts/oxlint-boundaries/boundaries.spec.ts`, TC-LAYOUT-005, 006 | — | ✅ | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC04/` |
| AC05 | Mọi lệnh kiểm đạt, số test không đổi, OpenAPI không đổi        | TC-LAYOUT-007, 008, 010                   | —              | ✅     | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC05/` |
| AC06 | Tài liệu cập nhật, grep đường dẫn cũ chỉ còn ở thư mục lịch sử | TC-LAYOUT-011                             | —              | ✅     | `.delivery/evidence/119-migrate-all-modules-to-plain-layout/e2e/AC06/` |

Evidence index: `.delivery/evidence/119-migrate-all-modules-to-plain-layout/INDEX.md` (11 PASS, từ `logs/verify-results.json` do `verify-checks.mjs` chạy thật). Look first: `scripts/generate-oxlint-boundaries.ts` (bước kiểm thư mục cũ, override spec của `services/`), rồi `logs/s3-checks.log`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

Báo cáo: `logs/review-standards.md`. Không có vi phạm cứng trong code.

| # | Severity | File:line | Finding | Standard | Verdict |
| - | -------- | --------- | ------- | -------- | ------- |
| S1 | hard | `docs/canonical/architecture/modules/user-profile.md:40,87` | còn `presentation/`, "tên thư mục cũ" | conventions §10: cập nhật tài liệu cùng PR | fixed |
| S2 | hard | `docs/canonical/testing/strategy.md:20,28` | còn `domain/`/`application/`, "module chưa theo layout" | như trên | fixed |
| S3 | hard | `docs/canonical/conventions/api-rules.md:68` | adapter ở `infrastructure/` | như trên | fixed |
| S4 | hard | `docs/canonical/testing/strategy.md:43` | chưa nói spec `services/` chạy adapter thật | quyết định 7 | fixed (thêm câu ngoại lệ) |
| S5 | smell | `scripts/generate-oxlint-boundaries.ts:112` | flag argument `servicesRules(dir, spec)` | baseline | reported |
| S6 | smell | `generate-oxlint-boundaries.ts:52`, `boundaries.spec.ts` describe | export thừa `LEGACY_FOLDERS`; tên nhóm không còn phân biệt | baseline | fixed |

### 4.2 Spec

Báo cáo: `logs/review-spec.md`. Cây `src/modules` khớp Ticket (trừ Q7); ADR 0015 `partial`, 0024/0029 `done`.

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| - | ---------------------------------------------- | --------- | ------- | ------- | ------- |
| P1 | missing | `error-logging-conventions.md:90`, `api-rules.md:62,68`, `prisma-conventions.md:103`, `.claude/rules/error-logging.md:10` | tên cũ dạng thư mục trần | AC06, Q6 | fixed |
| P2 | possibly wrong | `.claude/rules/prisma-schema.md:5` | glob `src/**/infrastructure/**` không còn khớp adapter | AC06 | fixed (`src/infrastructure/**`, `src/modules/**/data/**`) |
| P3 | missing | `docs/canonical/adr/0015-*.md:17,24` | thân ADR còn tên cũ | bước 4 chỉ yêu cầu mục Trạng thái | reported: ADR là bản ghi quyết định, 0024 thay phần tên |
| P4 | possibly wrong | `scripts/generate-oxlint-boundaries.ts:294-300` | mã thoát của `lint:boundaries`/`--check` chỉ kiểm tay | AC04 | reported: `main()` không có seam; kiểm tay ở `logs/s3-checks.log` |
| P5 | possibly wrong | `logs/s3-checks.log` | e2e cần đặt `FRONTEND_URL`/`CMS_URL` | AC05 | reported: môi trường local (mục 5 #3) |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| -- | ----------------------------- | ------- | ----- |
| AC01 | TC-LAYOUT-001, 002, 009; 796 unit | yes | |
| AC02 | TC-LAYOUT-003 | yes | |
| AC03 | TC-LAYOUT-004 | yes | |
| AC04 | `boundaries.spec.ts` (TC-LAYOUT-005, 006) | partly | mã thoát CLI kiểm tay (P4) |
| AC05 | TC-LAYOUT-007, 008, 010 | yes | |
| AC06 | TC-LAYOUT-011 + grep tên thư mục trần sau vòng 1 | yes | |

### 4.4 Scope

`check-scope.mjs`: OK. Fix loop: 1 vòng (`review-r1`: chỉ còn 2 lỗi có sẵn đã chấp nhận). File dùng chung đổi: `vitest.config.ts` (glob ngưỡng coverage, Q1), `scripts/generate-oxlint-boundaries.ts` (Ticket bước 3); consumer: `npm test`, `npm run lint`, `lint:boundaries:check` đều xanh.

### 4.5 Requested changes

| Date       | Request                                                                                   | Files                                       | Tests                    |
| ---------- | ----------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| 2026-12-14 | Danh sách 214 file dời/sửa import ghi ở `state.userRequested` thay cho plan (giới hạn 8 KB) | `src/modules/**` (danh sách trong state)    | TC-LAYOUT-002, 007, 008  |
| 2026-12-14 | Q7: đổi `payment-gateway.client.ts` → `payment-gateway.port.ts` cho R7, giữ class          | `src/modules/payment/services/contracts/payment-gateway.port.ts` | `conventions:check`, TC-LAYOUT-007 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| - | ---- | -------- | ----- |
| 1 | Có sẵn: oxlint complexity 31 ở hàm `lint()` `scripts/oxlint-boundaries/boundaries.spec.ts:24` (có trên HEAD; `npm run lint` không quét `scripts/`). User chấp nhận, không sửa | low | chủ repo |
| 2 | Có sẵn, chỉ máy local: `npm run format:check` báo `.playwright-mcp/*.yml` (gitignore, không trong repo) | low | user |
| 3 | E2E local: `.env` có `FRONTEND_URL=`/`CMS_URL=` rỗng làm 27 test `test/shared/auth/*` đỏ (`Invalid URL`); CI không có `.env`. Ghi ở `.delivery/gotchas/e2e-empty-url-env.md` | low | user |
| 4 | Q5 nới luật 2 cho `services/**/*.spec.ts` (được import adapter `data/` của scope, `src/infrastructure`, generated; vẫn cấm `PrismaService`, `nestjs-cls`) | low | reviewer |
| 5 | Cây trong file Ticket còn ghi `payment-gateway.client.ts` (Q7 đổi tên); spec mục 5 là nguồn quyết định | low | — |

## 6. Data left on shared environments

Không có. E2E chỉ ghi DB local `be_demo_test`.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
node .delivery/119-migrate-all-modules-to-plain-layout/verify-checks.mjs
node .claude/skills/delivering-tickets-be-demo/scripts/collect-evidence.mjs --key 119-migrate-all-modules-to-plain-layout --results .delivery/119-migrate-all-modules-to-plain-layout/logs/verify-results.json
```
