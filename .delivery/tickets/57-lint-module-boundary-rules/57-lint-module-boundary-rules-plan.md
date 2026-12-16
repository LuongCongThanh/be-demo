# 57-lint-module-boundary-rules: Plan

Spec: [57-lint-module-boundary-rules-spec.md](57-lint-module-boundary-rules-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | `scripts/check-conventions.ts`, ADR 0023, `module-architecture-conventions.md` | `scripts/check-conventions.spec.ts` TC-BOUND-001..004 | — | — |
| S2 | AC04, AC05, AC06, AC07 | `scripts/generate-oxlint-boundaries.ts`, `oxlint.json`, ADR 0029, `module-architecture-conventions.md` | `scripts/oxlint-boundaries/boundaries.spec.ts` TC-BOUND-005..008 | — | — |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `scripts/check-conventions.ts` | `checkUsersTableAccess(root)`: quét `src/**/*.ts` (bỏ `src/generated/`, `src/modules/auth/`, `src/modules/user-profile/`, `*.spec.ts`) và `prisma/**/*.ts` (bỏ file miễn của Q1); lỗi `R17: …: <file>:<dòng>` khi gặp `.user.<hàm delegate Prisma>(` hoặc `FROM/JOIN/UPDATE/INTO/TABLE users`; thêm vào `checkConventions` | — | — |
| AC02 | `scripts/check-conventions.ts`, `docs/canonical/adr/0023-split-identity-into-auth-and-user-profile.md`, `docs/canonical/conventions/module-architecture-conventions.md`, `docs/canonical/architecture/modules/auth.md` | Comment của R17 nêu: không phân biệt cột, không bắt quan hệ Prisma (Q4); ADR 0023 Hệ quả và §9 ghi R17 kiểm bảng, cột vẫn bằng review | — | — |
| AC03 | — | Không sửa `src/`; kiểm `swagger:check` và openapi không đổi | — | — |
| AC04 | `scripts/generate-oxlint-boundaries.ts`, `oxlint.json` | `utilsRules(dir)`: override `${dir}/utils/**` cấm `#${dir}/{api,admin,storefront,data}/**`, thông điệp "Luật 8 … (ADR 0029 luật 4)"; sinh lại `oxlint.json` | — | — |
| AC05 | `scripts/generate-oxlint-boundaries.ts` | Override giữ mọi luật khác của scope (BASE, luật 5, 6); không cấm `models/`, `services/`, hạ tầng | — | — |
| AC06 | — | `npm run lint:boundaries:check`, `npm run lint` trên nhánh | — | — |
| AC07 | `docs/canonical/adr/0029-module-helper-files-grouped-by-kind.md`, `docs/canonical/conventions/module-architecture-conventions.md`, `docs/supporting/plan/README.md` | Bỏ dòng "Lint chưa kiểm luật 4" (và câu Hệ quả nếu Q6 đồng ý); §9 thêm luật 8; README Phase 0 bỏ "Còn lại 57" | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `oxlint.json` (sinh) | Luật lint toàn repo chỉ sống ở đây | Mọi override cũ giữ nguyên; chỉ thêm override `utils/**` | `npm run lint`, lint-staged, CI |

## 2. Tests per AC

Test design: `.delivery/57-lint-module-boundary-rules/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `scripts/check-conventions.spec.ts`: TC-BOUND-001 `tx.user.findMany(`, `this.prisma.user.update(` ngoài auth/user-profile → R17 kèm file:dòng; TC-BOUND-002 SQL thô `FROM users`, `UPDATE "users"` → R17; TC-BOUND-003 cùng code trong auth, user-profile, prisma/seed.ts, file spec, src/generated → không lỗi; users_count, userId, order.user không phải truy cập → không lỗi | — | — | — |
| AC02 | `scripts/check-conventions.spec.ts`: TC-BOUND-004 `include: { user: true }` không bị R17 bắt (giới hạn được ghi lại) | — | — | — |
| AC03 | `scripts/check-conventions.spec.ts`: TC-BOUND-009 `checkConventions()` trên repo thật trả rỗng; `npm run swagger:check` đạt, openapi không đổi | — | — | — |
| AC04 | `scripts/oxlint-boundaries/boundaries.spec.ts`: TC-BOUND-005 `utils/` của module và của feature import `api/`, `admin/`, `storefront/`, `data/` của chính scope → L8 | — | — | — |
| AC05 | `scripts/oxlint-boundaries/boundaries.spec.ts`: TC-BOUND-006 `utils/` import `models/`, `services/contracts/`, `utils/`, `#src/common/**`, port hạ tầng → không lỗi; TC-BOUND-007 `utils/` vẫn chịu luật 5, 6 và R1 tương đối | — | — | — |
| AC06 | TC-BOUND-008: `npm run lint:boundaries:check` và `npm run lint` đạt trên nhánh | — | — | — |
| AC07 | TC-BOUND-010: grep "Lint chưa kiểm luật 4" trong ADR 0029 rỗng | — | — | — |

## 3. Test data (capability `real-api`)

Không dùng.

## 4. Shared-environment writes (approved at G1)

Không có.
