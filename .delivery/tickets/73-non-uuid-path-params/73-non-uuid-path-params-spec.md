# 73-non-uuid-path-params: addressId không phải UUID trả 404 hoặc 400, không phải 500 — Spec

|  |  |
| --- | --- |
| Ticket | [73](../../../docs/supporting/plan/tasks/done/73-non-uuid-path-params.md) |
| Linked docs | Ticket 62 (nguồn), Ticket 51 (phần inventory, chọn 400), `conventions/api-rules.md` |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

`PATCH` và `DELETE /me/addresses/:addressId` với `addressId` không phải UUID trả 500, vì Prisma ném lỗi định dạng UUID. Ticket thêm `ParseUUIDPipe` để trả 400, thống nhất với Ticket 51 (`variantId`, `countId`), và bỏ `it.skip` của case e2e. Phần inventory đã giao ở 51.

| Bug |  |
| --- | --- |
| Environment / role | local, Khách hàng đã đăng nhập |
| Steps to reproduce | `PATCH /api/v1/me/addresses/not-a-uuid` (body hợp lệ), `DELETE /api/v1/me/addresses/not-a-uuid` |
| Actual → expected | 500 → 400 |
| Red command | `npx vitest run --config ./vitest.config.e2e.ts test/storefront/user-profile/me-addresses.e2e-spec.ts` → `expected 500 to be 400` |
| Root cause | `src/modules/user-profile/storefront/controllers/me-addresses.controller.ts:46,58`: `@Param('addressId')` không có `ParseUUIDPipe`, chuỗi đi thẳng vào Prisma `@db.Uuid`; confirmed by red e2e |
| Regression seam | e2e `me-addresses.e2e-spec.ts` (TC-UUID-001), qua app thật |

Trace to origin:

| Bug line | Origin AC / decision (ticket, version) | Code today | Verdict |
| --- | --- | --- | --- |
| AC01 | `api-rules.md:53` "Param id dùng đúng pipe theo kiểu trong schema: `ParseUUIDPipe`"; Ticket 51 chọn 400 | `me-addresses.controller.ts:46,58` không có pipe → 500 | bug |

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `PATCH /me/addresses/not-a-uuid` và `DELETE /me/addresses/not-a-uuid` không trả 500; chọn 404 hay 400 thống nhất với 51 | local | — | `ParseUUIDPipe` → 400; khai 400 trong OpenAPI | user-profile | — |

To code: AC01. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `PATCH /me/addresses/:addressId`, `DELETE /me/addresses/:addressId` | changed | `addressId` không phải UUID → 400 (trước: 500); OpenAPI khai 400, 401, 403, 404 | AC01 |

New errors to handle: `400` id sai định dạng.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | 404 hay 400 | A 400 (`ParseUUIDPipe`); B map thành 404 | A: Ticket 51 làm trước đã chốt 400; ticket ghi "ticket sau theo" | A | ticket 73; Ticket 51 Kết quả | no |
| Q2 | AC01 | Khai lỗi trong OpenAPI | — | `@ApiErrorResponses(400, 401, 403, [404, …])` cho hai route đổi, như `cart.controller.ts` | như đề xuất | `api-rules.md:111` | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | src/modules/user-profile/storefront/controllers/me-addresses.controller.ts, docs/openapi/openapi.json, test/storefront/user-profile/me-addresses.e2e-spec.ts | `ParseUUIDPipe` cho `addressId`; `@ApiErrorResponses` hai route; OpenAPI sinh lại | me-addresses.e2e-spec.ts: TC-UUID-001 `not-a-uuid` ở PATCH và DELETE → 400 | — | — | — |

Strings / locale keys: —. Loading / error / empty: 400 id sai định dạng. Shared-environment writes: none.

## 7. Source change history

—
