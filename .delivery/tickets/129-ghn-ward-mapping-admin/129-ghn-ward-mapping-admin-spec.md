# 129-ghn-ward-mapping-admin: Admin ánh xạ phường/xã sang GHN — Spec

|  |  |
| --- | --- |
| Ticket | [129](../../../docs/supporting/plan/tasks/done/129-ghn-ward-mapping-admin.md) |
| Linked docs | business/03 US-1004; business/02 §3.2; `modules/fulfillment.md` §4, §10.2; `11-database.md` `ghn_ward_mappings`; `sources/research.md` (danh mục GHN v3) |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | GHN: API công khai; chưa thử sandbox (không có token) |

## 1. What the ticket does

Bảng `ghn_ward_mappings` nối mỗi phường/xã của danh mục 127 với ID và tên của GHN. Lệnh đồng bộ khớp theo tên từ danh mục GHN v3. Admin xem phường/xã chưa ánh xạ cùng số đơn bị ảnh hưởng và sửa tay. Tạo Vận đơn dùng tên GHN khi có ánh xạ, nên đơn có Cờ do thiếu ánh xạ bàn giao lại được. Ticket 130 dùng ID phường của bảng này để tính phí.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `ghn_ward_mappings` (ID và tên phường, tỉnh của GHN) và lệnh đồng bộ theo tên từ danh mục GHN v3 | local + external | GHN trả danh mục | migration, adapter danh mục, lệnh đồng bộ (Q1, Q3, Q4) | fulfillment, CLI | — |
| AC02 | Admin xem phường/xã chưa ánh xạ cùng số đơn có Cờ do thiếu ánh xạ, và cập nhật ánh xạ cho một phường/xã | local | GHN trả danh mục | hai route (Q2, Q6–Q9) | checkout admin | — |
| AC03 | Ghi người xác nhận ánh xạ; đơn có Cờ do thiếu ánh xạ tiếp tục xử lý được sau khi ánh xạ hợp lệ | local + external | GHN tạo đơn | `verified_by`, audit; tạo Vận đơn dùng tên GHN (Q2, Q10) | fulfillment, checkout | — |
| AC04 | Kiểm thử quyền Admin-only, danh sách phường chưa ánh xạ, cập nhật ánh xạ và xử lý Cờ liên quan | local | — | hai Quyền mới, e2e (Q5) | security, test | — |

To code: AC01–AC04. External: GHN (kiểm bằng fake; capability `real-api` tắt).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/ghn-ward-mappings` | new | `unmapped=true`, `page`, `limit`; `{ data: [{ wardCode, wardName, provinceCode, provinceName, flaggedOrderCount, mapping }], meta }`; 400, 401, 403 | AC02 |
| `PUT /admin/ghn-ward-mappings/:wardCode` | new | `{ ghnProvinceId, ghnWardId }` → 200 dòng trên; 400 `invalid_ghn_ward`, 401, 403, 404, 503 | AC02, AC03 |
| GHN `GET /shiip/public-api/v3/master-data/province/all`, `…/ward/all-by-province-id` | external | `offset`, `limit` = 200 | AC01, AC02 |

New errors to handle: GHN lỗi tạm thời, từ chối quyền hoặc thiếu cấu hình khi lưu ánh xạ → 503, không ghi gì.

## 4. Screens / modules

- `fulfillment`: bảng, khớp tên, dịch vụ ánh xạ, adapter danh mục, tên GHN khi tạo Vận đơn.
- `checkout`: route Admin, đếm đơn có Cờ, `details.reason` của Cờ.
- `src/sync-ghn-wards.ts`: tiến trình chạy một lần (`npm run ghn:sync-wards`).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Cột của bảng | 3 cấp cũ; 2 cấp | 2 cấp | `ghn_province_id/name`, `ghn_ward_id/name`, `verified_by`, `created_at`, `updated_at`; không có quận | ticket (user 2026-12-24) | no |
| Q2 | AC02, AC03 | Cờ nào là "do thiếu ánh xạ" | mọi Cờ của phường; Cờ có lý do | Cờ có lý do | `shipment_creation_failed` với `details.reason = ghn_ward_unmapped`: chưa ánh xạ và GHN trả 400 có thể do địa chỉ | ticket; US-1004 AC1 | no |
| Q3 | AC01 | Khớp tên thế nào | tên; tên + `extension_names` | cả hai | bỏ qua hoa thường, vị trí dấu; đúng một đơn vị GHN đang hoạt động mới khớp, còn lại để Admin | ticket; research GHN | no |
| Q4 | AC01 | Đồng bộ lại có ghi đè | có; không | chỉ dòng tự động | dòng có `verified_by` giữ nguyên; dòng tự động cập nhật khi GHN đổi; không xoá dòng | default: US-1004 AC2 (Admin quyết định) | no |
| Q5 | AC04 | Quyền | một; cặp VIEW/MANAGE | cặp | `ADMINISTRATION_GHN_WARD_MAPPING_VIEW`, `…_MANAGE`, chỉ Admin | default: business/02 §3.2 | no |
| Q6 | AC02 | Route ở module nào | fulfillment; checkout | checkout | cả hai route ở `checkout/admin`, gọi `FulfillmentService` | ticket; module-architecture §7 | no |
| Q7 | AC02 | Admin gửi gì | ID và tên; chỉ ID | chỉ ID | tên lấy nguyên văn từ danh mục GHN; ID không có → 400 `invalid_ghn_ward` | ticket ("ánh xạ hợp lệ", "đúng nguyên văn") | no |
| Q8 | AC02 | Admin tìm ID GHN ở đâu | route danh mục; lệnh đồng bộ | lệnh đồng bộ | lệnh in phường chưa khớp và phường GHN chưa dùng (ID, tên) của tỉnh đó; không thêm route | default: fulfillment.md §4 (hai route) | no |
| Q9 | AC02 | Thứ tự danh sách | theo tên; đơn bị ảnh hưởng trước | đơn trước | `flaggedOrderCount` giảm dần, rồi mã phường | default: US-1004 AC1 | no |
| Q10 | AC03 | Chưa ánh xạ thì có chặn tạo Vận đơn | chặn; gửi tên 127 | gửi tên 127 | có ánh xạ → tên GHN; chưa có → tên 127 như Ticket 32 | ticket (user 2026-12-24) | no |
| Q11 | AC03 | Sau khi ánh xạ có tự bàn giao, gỡ Cờ | tự; Staff | Staff | Staff bàn giao lại; gỡ Cờ thuộc Ticket 33 | US-1004 AC2; order-flag.repository | no |

New glossary terms: none.

## 7. Source change history

—
