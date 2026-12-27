# 129-ghn-ward-mapping-admin: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [129](../../../docs/supporting/plan/tasks/done/129-ghn-ward-mapping-admin.md) — Admin ánh xạ phường/xã sang GHN |
| Code | `feature/129-ghn-ward-mapping-admin` — commits: `git log --oneline --grep "(129)"` |
| Date | 2026-12-28 |
| Mode | full (slices S1, S2) |
| Results | unit 1393/1393 · e2e 758/758 (1 skip có sẵn) · real API 0/0 (không chạy) |

## 1. Summary

Cả 4 AC đạt bằng test local. Bảng `ghn_ward_mappings` giữ ID và tên 2 cấp của GHN; `npm run ghn:sync-wards` khớp theo tên và in phường chưa khớp. Admin xem phường chưa ánh xạ kèm số đơn bị ảnh hưởng và ánh xạ bằng ID phường GHN (tên lấy từ danh mục GHN). Tạo Vận đơn gửi tên GHN khi có ánh xạ, nên đơn có Cờ do thiếu ánh xạ bàn giao lại được. GHN thật chưa được gọi (mục 5).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng và lệnh đồng bộ | `ghn-ward-mappings-migration.e2e-spec.ts:35` TC-SHP-033; `ghn-ward-sync.e2e-spec.ts:45` TC-SHP-034; `ghn-ward-mapping.model.spec.ts`, `ghn-ward-sync.service.spec.ts`, `ghn-http.client.spec.ts` | test DB, danh mục GHN giả | ✅ | `evidence/129-ghn-ward-mapping-admin/e2e/AC01/` |
| AC02 | Xem phường chưa ánh xạ, cập nhật | `ghn-ward-mappings.e2e-spec.ts:80` TC-SHP-035, `ghn-ward-mappings.e2e-spec.ts:103` TC-SHP-036, `ghn-ward-mappings.e2e-spec.ts:119` TC-SHP-037, `ghn-ward-mappings.e2e-spec.ts:139` TC-SHP-038 | đơn COD có Cờ | ✅ | `evidence/129-ghn-ward-mapping-admin/e2e/AC02/` |
| AC03 | Người xác nhận; đơn có Cờ xử lý tiếp | `ghn-ward-mapping-handover.e2e-spec.ts:79` TC-SHP-039; `shipment-creation.service.spec.ts` | API + worker, GHN giả | ✅ | `evidence/129-ghn-ward-mapping-admin/e2e/AC03/` |
| AC04 | Quyền Admin-only | `ghn-ward-mappings.e2e-spec.ts:149` TC-SHP-040; `role-permissions.spec.ts` | ADMIN, STAFF, CUSTOMER | ✅ | `evidence/129-ghn-ward-mapping-admin/e2e/AC04/` |

Evidence index: `evidence/129-ghn-ward-mapping-admin/INDEX.md`. Look first: `test/system/ghn-ward-mapping-handover.e2e-spec.ts` và `src/modules/checkout/services/ghn-ward-mappings.service.ts`.

### Verification

Gate: `.delivery/129-ghn-ward-mapping-admin/logs/gate/verify/summary.md` (GATE GREEN, 14 bước), `.delivery/129-ghn-ward-mapping-admin/verification.json`. Ngoài gate: `npm test`, `npm run typecheck`, `npm run test:e2e` đầy đủ và `npm run test:scripts` xanh. Lệnh `npm run ghn:sync-wards` chạy bản build với máy chủ GHN giả qua HTTP: thoát mã 0, token sai thì thoát mã 1.

- Real API: không chạy (sandbox cần token của chủ dự án).
- Không ngoại lệ được chấp nhận, không test đỏ có sẵn.

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` f60620e0 (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 58 file / 2469 dòng; `review-spec.diff` 30 file / 1317 dòng |
| Mode | main: hai lượt trong phiên chính, cùng ngữ cảnh với người viết code (phiên không được tạo worker) |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/`, `docs/agents/code-review.md`, `.claude/rules/` |
| Spec inputs | spec, plan, ticket, US-1004, `openapi.json`, `check-ac-trace`; `userRequested` rỗng |
| Mechanical checks | check-state, check-test-design (4 AC), check-ac-trace, check-scope (59 planned) OK; cap:boundaries GREEN |
| Rounds | 0: không phát hiện nào cần sửa code |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nit | `ghn-ward-mappings.service.ts` | xếp và phân trang trong bộ nhớ | api-rules: phân trang | reported: danh mục cố định ~3.300 dòng, số đơn ở module khác |
| S2 | nit | `ghn-ward-mapping.service.ts` | ánh xạ cũ trong audit đọc không khoá dòng | prisma-conventions §4 | reported: hệ thống chỉ có một Admin |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `ghn-http.client.ts` | lý do của Cờ là suy đoán vì GHN không có mã riêng cho tên phường sai | AC02, Q2 | reported: `details.error` giữ lời GHN, tài liệu nêu rõ |
| P2 | possibly wrong | `ghn-ward-sync.service.ts` | GHN bỏ một phường thì dòng tự động cũ được giữ | AC01, Q4 | reported: lệnh in phường đó |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `ghn-ward-mappings-migration.e2e-spec.ts:35` TC-SHP-033; `ghn-ward-sync.e2e-spec.ts:45` TC-SHP-034 | yes với GHN giả | cột, khoá ngoại, CHECK; chạy lại, giữ dòng Admin |
| AC02 | `ghn-ward-mappings.e2e-spec.ts:80` TC-SHP-035, `ghn-ward-mappings.e2e-spec.ts:103` TC-SHP-036, `ghn-ward-mappings.e2e-spec.ts:119` TC-SHP-037, `ghn-ward-mappings.e2e-spec.ts:139` TC-SHP-038 | yes | chỉ đếm Cờ chưa gỡ có lý do, mỗi đơn một lần; lỗi không ghi gì |
| AC03 | `ghn-ward-mapping-handover.e2e-spec.ts:79` TC-SHP-039; `ghn-ward-mappings.e2e-spec.ts:103` TC-SHP-036 | yes | `verified_by`, audit, tên gửi GHN, `PACKING` → `SHIPPING` |
| AC04 | `ghn-ward-mappings.e2e-spec.ts:149` TC-SHP-040 | yes | 401, 403 trên cả hai route |

### 4.4 Scope

`check-scope`: SCOPE OK. File dùng chung: `create-test-app.ts` (tuỳ chọn `ghn`), `permission.enum.ts`, `business-errors.ts`; hành vi cũ giữ nguyên, toàn bộ e2e xanh. US-1004 trong business/03 sửa theo quyết định của chủ dự án ngày 2026-12-24 (không có quận, Cờ `shipment_creation_failed`).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

### 4.6 Review gaps

Không có gap nào.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Danh mục GHN v3 và tên phường chưa thử với GHN thật; làm theo tài liệu GHN đọc ngày 2026-12-28 | medium | nghiệm thu sandbox |
| 2 | Sau khi triển khai phải chạy `npm run ghn:sync-wards` (cần `GHN_TOKEN`, `GHN_SHOP_ID`), nếu không mọi phường đều "chưa ánh xạ" | medium | vận hành |
| 3 | Admin lấy ID phường GHN từ kết quả lệnh đồng bộ; chưa có route tra danh mục GHN | low | Ticket sau nếu CMS cần |
| 4 | Cờ chỉ gỡ được khi có Ticket 33; `flaggedOrderCount` của phường đã ánh xạ còn tính tới lúc đó | low | Ticket 33 |
| 5 | Cờ tạo trước ticket này không có `reason` nên không được đếm; đơn vẫn bàn giao lại được | low | — |
| 6 | Broker không cho `gh pr list`, nên chưa kiểm được PR khác đang mở cho ticket 129 | low | chủ dự án |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có (chỉ DB test local, spec tự dọn) | 2026-12-28 | — | — |

## 7. Re-run

```bash
bash scripts/test-db-sync.sh
npx vitest run src/modules/fulfillment src/modules/checkout src/security
npx vitest run --config ./vitest.config.e2e.ts test/admin/checkout/ghn-ward-mappings.e2e-spec.ts test/system/ghn-ward-mapping-handover.e2e-spec.ts test/system/ghn-ward-sync.e2e-spec.ts test/system/ghn-ward-mappings-migration.e2e-spec.ts
```
