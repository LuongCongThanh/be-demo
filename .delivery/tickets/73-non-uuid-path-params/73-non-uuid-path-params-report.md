# 73-non-uuid-path-params: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [73-non-uuid-path-params](../../../docs/supporting/plan/tasks/todo/73-non-uuid-path-params.md) — addressId không phải UUID trả 404 hoặc 400, không phải 500 |
| Code | `fix/73-non-uuid-path-params` — commits: `git log --oneline --grep "(73)"` |
| Date | 2026-12-22 |
| Mode | lite |
| Results | unit 0/0 (không có unit test liên quan) · e2e 7/7 · real API — |

## 1. Summary

AC01 đạt: `PATCH` và `DELETE /me/addresses/not-a-uuid` trả 400 thay vì 500, nhờ `ParseUUIDPipe` trên `addressId`, thống nhất với Ticket 51. OpenAPI khai 400, 401, 403, 404 cho hai route. Case e2e `it.skip` cũ nay chạy thật (TC-UUID-001). Thêm `.claude/settings.local.json` vào `.prettierignore` theo yêu cầu người dùng.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | `PATCH`/`DELETE /me/addresses/not-a-uuid` không trả 500 (400 như Ticket 51) | `test/storefront/user-profile/me-addresses.e2e-spec.ts`, TC-UUID-001 | Khách hàng đăng nhập, id `not-a-uuid` | ✅ | `.delivery/evidence/73-non-uuid-path-params/e2e/AC01/tc-uuid-001/` |

Evidence index: `.delivery/evidence/73-non-uuid-path-params/INDEX.md`. Look first: `e2e/AC01/tc-uuid-001/`.

### Verification

Gate summary: `.delivery/73-non-uuid-path-params/logs/gate/verify/summary.md` (GATE GREEN); `verification.json`: `.delivery/73-non-uuid-path-params/verification.json`. Không bỏ check bắt buộc nào. `script:format` từng đỏ vì file cá nhân `.claude/settings.local.json`; người dùng chọn thêm nó vào `.prettierignore` (mục 4.5). AC01: assertion `me-addresses.e2e-spec.ts:125` (PATCH → 400) và `:126` (DELETE → 400).

## 3. External requests

—

## 4. Code review

Mode `parallel`: hai worker mới, Standards đọc `review-standards.diff`, Spec đọc `review-spec.diff` + `review-test-titles.txt`; fixed point `HEAD`. Một vòng sửa (S1).

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | smell | me-addresses.e2e-spec.ts:122 | Tên test thiếu mã TC | strategy.md *Tên test*: mã rồi `:` | fixed (`TC-UUID-001: …`) |
| S2 | smell | me-addresses.e2e-spec.ts:122-127 | Chỉ kiểm status | strategy.md *Assertion* | reported: id không phải UUID không khớp dòng nào, không có trạng thái cuối để kiểm |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | me-addresses.e2e-spec.ts:115-120 | 401/403 chỉ kiểm ở GET/POST | AC01 | reported: guard ở mức controller, PATCH/DELETE cùng hành vi |
| P2 | possibly wrong | me-addresses.e2e-spec.ts:125-126 | Chỉ kiểm status | AC01 | reported: AC chỉ đòi không trả 500, như Ticket 51 |
| P3 | out of scope | ticket 73 | `status: todo` | — | reported: đóng ở publish (R15) |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-UUID-001 (`me-addresses.e2e-spec.ts:125-126`) | yes | Qua app thật, token Khách hàng, body hợp lệ |

### 4.4 Scope

`check-scope`: GREEN. File chung: `.prettierignore` (yêu cầu người dùng, chỉ thêm một dòng ignore). `docs/openapi/openapi.json` sinh lại bằng `npm run openapi:write`. Không có file ngoài plan.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-22 | Bỏ `.claude/settings.local.json` khỏi Prettier để file cá nhân không làm `format:check` đỏ | `.prettierignore` | `script:format` GREEN |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Không có | — | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | — | — |

## 7. Re-run

```bash
npx vitest run --config ./vitest.config.e2e.ts test/storefront/user-profile/me-addresses.e2e-spec.ts
npm run openapi:write && git diff --exit-code docs/openapi/openapi.json
npm run format:check
```
