# 127-administrative-units-api: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [127-administrative-units-api](../../../docs/supporting/plan/tasks/done/127-administrative-units-api.md) — Danh mục đơn vị hành chính 2 cấp: bảng `provinces`, `wards` và API public |
| Code | `feature/127-administrative-units-api` — commits: `git log --oneline --grep "(127)"` |
| Date | 2026-12-24 |
| Mode | full (slices S1–S2) |
| Results | unit 1155/1155 · e2e 118/118 (17 file của ticket) · real API — |

## 1. Summary

AC01–AC09 đạt, không AC nào bị chặn. Migration tạo `provinces`, `wards` và nạp 34 tỉnh/thành, 3.321 phường/xã. `GET /provinces` và `GET /provinces/:code/wards` là public, cache được, giới hạn 120 request/phút. Tính thử và sổ địa chỉ từ chối mã sai bằng 400 `invalid_province` hoặc `invalid_ward`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Hai bảng, FK sang tỉnh | `administrative-units-migration.e2e-spec.ts`, TC-ADM-001 | be_demo_test | ✅ | `.delivery/evidence/127-administrative-units-api/e2e/AC01/` |
| AC02 | Nạp lại không trùng, tắt đơn vị bị bỏ | cùng file, TC-ADM-002; `administrative-units-sql.spec.ts` | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Danh sách tỉnh, thứ tự tiếng Việt | `provinces.e2e-spec.ts`, TC-ADM-003 | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Phường của tỉnh, 404 | `provinces.e2e-spec.ts`, TC-ADM-004 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | `Cache-Control`, 429 | TC-ADM-005, `provinces-rate-limit.e2e-spec.ts` TC-ADM-006 | be_demo_test, Redis | ✅ | `…/e2e/AC05/` |
| AC06 | 400 kèm `code` ở Tính thử và sổ địa chỉ | `checkout.e2e-spec.ts` TC-ADM-007; `me-addresses.e2e-spec.ts` TC-ADM-008, 009 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | OpenAPI có hai path | `step:script:swagger` | — | ✅ | `…/logs/` |
| AC08 | Fixture dùng `79`/`26740` | `step:tests`, `step:e2e` | — | ✅ | `…/logs/` |
| AC09 | Tài liệu canonical khớp code | `step:script:conventions` | — | ✅ | `…/logs/` |

Evidence index: `.delivery/evidence/127-administrative-units-api/INDEX.md`. Look first: `e2e/AC06/`.

### Verification

Gate `.delivery/127-administrative-units-api/logs/gate/verify/summary.md`, `verification.json`: mọi bước GREEN, không bỏ qua bước nào, không ngoại lệ.

Dữ liệu đối chiếu với sunshine-tech/VietnamProvinces: đủ 34 và 3.321 mã, không lệch tỉnh. 22 tên khác loại đơn vị (nguồn này "Phường", nguồn kia "Xã"): 10 ở Đồng Nai (Nghị quyết 237/NQ-UBTVQH16), 12 ở Bắc Ninh (388/NQ-UBTVQH16); nguồn kia chưa cập nhật.

## 3. External requests

Không có.

## 4. Code review

How it ran:

| | |
| --- | --- |
| Base | `9df7248f` |
| Diffs | `review-standards.diff` 1759 dòng, `review-spec.diff` 793 dòng; bỏ file sinh (JSON dữ liệu, migration dữ liệu, `oxlint.json`, `openapi.json`) |
| Mode | parallel: hai worker mới, chỉ đọc |
| Standards sources | `AGENTS.md`, `.claude/rules/`, `docs/canonical/conventions/`, `docs/canonical/testing/` |
| Spec inputs | spec, plan, ticket, `evidence-map.json`, danh sách test |
| Mechanical checks | check-state, check-test-design, check-ac-trace, check-scope: OK |
| Rounds | 1: sửa S3, P2, P3 và thêm ca thiếu trường (P4); verify chạy lại GREEN |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | Low | `src/modules/user-profile/storefront/dto/customer-address.dto.ts:16` | Sổ địa chỉ không trim mã, Tính thử có trim | không có luật | reported: mã lấy từ `GET /provinces`; thừa khoảng trắng → 400 có `code` |
| S2 | Low | `src/modules/user-profile/services/customer-profile.service.ts` | `provinceName`, `wardName` không đối chiếu danh mục | không có luật | reported: có từ trước, ngoài AC |
| S3 | Low | `test/storefront/fulfillment/provinces.e2e-spec.ts` | Số lượng viết cứng | README dữ liệu | fixed: lấy từ file dữ liệu |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `src/modules/checkout/services/checkout.spec.ts:287` | Còn mã `26734` | AC08 | reported: cố ý, fingerprint ghi từ trước Ticket 88 |
| P2 | missing | `test/storefront/user-profile/me-addresses.e2e-spec.ts` | Đơn vị ngừng hoạt động chưa có e2e | AC06 | fixed: TC-ADM-008, 009 |
| P3 | possibly wrong | `docs/canonical/architecture/modules/fulfillment.md:17` | Câu "Các bảng dưới" mơ hồ | AC09 | fixed |
| P4 | missing | `test/storefront/checkout/checkout.e2e-spec.ts` | BR-ORD-04 gồm cả thiếu trường, chưa có test mang mã luật (main session thấy) | traceability | fixed: TC-ADM-007, 008 |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-ADM-001 | yes | |
| AC02 | TC-ADM-002, unit SQL | yes | |
| AC03 | TC-ADM-003 | yes | |
| AC04 | TC-ADM-004 | yes | |
| AC05 | TC-ADM-005, 006 | yes | `/provinces` dùng chung `@Throttle` của class |
| AC06 | TC-ADM-007, 008, 009 | yes | |
| AC07 | `script:swagger` | yes | |
| AC08 | unit SQL, bộ e2e | yes | |
| AC09 | `script:conventions`, review | yes | |

### 4.4 Scope

`check-scope` OK. File dùng chung: `schema.prisma`, `business-errors.ts`, `app.module.ts`, `api-tags.ts` (chỉ thêm).

### 4.5 Requested changes

Không có.

### 4.6 Review gaps

Không có.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | Client gửi mã cũ (trước 07/2025) nay nhận 400 ở Tính thử và sổ địa chỉ; CMS, Storefront cần lấy mã từ `GET /provinces` | Medium | Client |
| R2 | Địa chỉ đã lưu với mã cũ vẫn đọc được, nhưng Tính thử với mã đó bị từ chối | Low | Client |
| R3 | Redis mất kết nối thì hai route trả 503 (ADR 0008) | Low | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có: chỉ migrate DB local `be_demo_test` | 2026-12-24 | — | — |

## 7. Re-run

```bash
npx vitest run --project app
npx vitest run --config ./vitest.config.e2e.ts test/storefront/fulfillment test/system/administrative-units-migration.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts test/storefront/user-profile/me-addresses.e2e-spec.ts
```
