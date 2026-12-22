# 89-back-office-audit-and-settings: Audit back-office, Cấu hình vận hành và lịch sử thay đổi — Spec

|  |  |
| --- | --- |
| Ticket | [89](../../../docs/supporting/plan/tasks/todo/89-back-office-audit-and-settings.md) |
| Linked docs | ADR 0005, ADR 0013, `modules/administration.md` §1, `11-database.md` §4.1/§4.12, US-1002 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Mọi route ghi back-office của Catalog, Giá khuyến mãi và Voucher ghi một dòng `audit_logs` trong cùng transaction (ADR 0005); Tồn kho đã có sổ biến động nên không ghi. Phần gộp từ Ticket 113: Admin xem/sửa ba giá trị Cấu hình vận hành (Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD), đọc lịch sử sửa và audit log back-office. Checkout đọc giá trị cấu hình thay cho hằng số. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Route ghi Danh mục, Ảnh Danh mục, Ngôn ngữ Danh mục ghi đúng một dòng audit khi thành công, không dòng nào khi bị từ chối | local | — | audit 8 route `admin-category*` | catalog/category | — |
| AC02 | Như AC01 cho Sản phẩm, Biến thể, ảnh Sản phẩm (trừ `presign`) | local | — | audit 11 route `admin-product` | catalog/product | — |
| AC03 | Như AC01 cho Size, Màu | local | — | audit 4 route | catalog/product-option | — |
| AC04 | Như AC01 cho Giá khuyến mãi | local | — | audit 4 route | catalog/pricing | — |
| AC05 | Như AC01 cho Voucher | local | — | audit 3 route | voucher | — |
| AC06 | `audit_logs.entity_id` đổi sang `text`; `PATCH /admin/languages/:locale` ghi `entity_id` = `locale` (phương án A) | local | — | migration + index dựng lại | prisma | — |
| AC07 | Response và Swagger của các route ghi hiện có không đổi | local | — | kiểm `openapi:write` chỉ thêm route mới | openapi | — |
| AC08 | Chỉ Admin xem và sửa ba giá trị cấu hình qua `ADMINISTRATION_SETTINGS_VIEW` / `_MANAGE`; Quản lý shop không có | local | — | `GET /admin/settings`, `PATCH /admin/settings/:key` | administration/settings | — |
| AC09 | Mỗi lần sửa cấu hình ghi trước/sau, người thực hiện, thời điểm; Admin đọc qua `GET /admin/settings/history` | local | — | audit `setting.update`, route lịch sử | administration/settings | — |
| AC10 | Admin đọc audit log back-office qua `GET /admin/audit-logs`; thao tác xem không ghi audit | local | — | route đọc có lọc, phân trang | administration/audit | — |
| AC11 | Giá trị mới chỉ áp dụng cho Tính thử tạo sau đó; Tính thử cũ lệch bị `409` (ADR 0013) | local | — | calculator đọc cấu hình, đưa vào `fingerprint` | checkout | — |
| AC12 | Giữ hàng, hạn link thanh toán cố định; không đưa thông tin doanh nghiệp, chính sách vào Settings | local | — | chỉ nhận đúng ba key | administration/settings | — |
| AC13 | Như AC01 cho 12 route ghi mới: Vải, ảnh Vải, Style option, ảnh Style option, Size chart, Suit component, Vải của SP (Q1) | local | — | audit 12 route | catalog/* | — |

To code: AC01–AC13. Tài liệu (ADR 0005, ADR mới của Q3, canonical) đi cùng AC mà chúng mô tả. External: —. Ánh xạ phường/xã GHN thuộc Ticket 32, ngoài phạm vi.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| 30 route ghi ở AC01–AC05 | changed (nội bộ) | không đổi | AC01–AC07 |
| `GET /admin/settings` | new | `[{ key, value, updatedAt, updatedBy }]` | AC08, AC12 |
| `PATCH /admin/settings/:key` | new | body `{ value: int ≥ 0 }` → setting đã sửa | AC08, AC09, AC12 |
| `GET /admin/settings/history` | new | trang dòng audit `entity_type = setting` | AC09 |
| `GET /admin/audit-logs` | new | lọc `actorUserId`, `entityType`, `entityId`, `from`, `to`; phân trang | AC10 |
| `POST /checkout/quote`, `POST /checkout/orders/COD` | changed (nội bộ) | không đổi hình dạng | AC11 |

New errors to handle: `400` key ngoài danh sách hoặc giá trị không hợp lệ; `403` thiếu Quyền; `409` Tính thử lệch sau khi đổi cấu hình (đã có).

## 4. Screens / modules

- `administration`: thêm `settings/` (port `SettingsRepository`, `SettingsService`, controller) và `audit/` (đọc `audit_logs`). Bảng `settings` mới (§4.12).
- `checkout`: calculator và đặt đơn COD đọc ba giá trị qua Port riêng của checkout, ghép tại composition root (Q3).
- Catalog, Voucher: inject `AuditLog` vào service ghi, gọi `record(entry)` trong `TransactionRunner.run()`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01–AC05 | 12 route ghi mới (Vải, Style option, Size chart, Suit, Vải của SP) không có trong bảng | A thêm vào ticket; B ticket mới | A: ADR 0005 đòi mọi route ghi, cùng một cách làm | A: thêm AC13 (12 route) | user, 2026-12-22 | no |
| Q2 | AC10 | Quyền đọc `GET /admin/audit-logs` chưa được đặt tên | A `ADMINISTRATION_AUDIT_LOG_VIEW`; B dùng `SETTINGS_VIEW` | A: Quyền riêng, chỉ Admin | A: ADMINISTRATION_AUDIT_LOG_VIEW, chỉ Admin | user, 2026-12-22 | no |
| Q3 | AC11 | 01-system cấm module nghiệp vụ gọi sang `settings`; administration.md cho `ordering` gọi `getSetting` | A Port của checkout ghép ở composition (như ADR 0035); B import thẳng | A, kèm ADR mới ghi ngoại lệ | A: Port của checkout ghép ở src/composition/ + ADR mới | user, 2026-12-22 | ADR mới |
| Q4 | AC09 | Lịch sử cấu hình lưu ở đâu | `audit_logs` lọc `entity_type = setting`; bảng riêng | `audit_logs`, `entity_id` = key | `audit_logs`, `entity_id` = key | administration.md §1.4–1.5; ticket phương án A | no |
| Q5 | AC08, AC12 | Tên key và giá trị khi chưa có dòng | — | `shipping.fallback_fee`, `shipping.free_threshold`, `cod.max_order_total`; thiếu dòng → hằng số hiện tại | như đề xuất | default: shipped behaviour stands (30.000 / 500.000 / 10.000.000) | no |
| Q6 | AC11 | Cache `getSetting` | cache ngắn; đọc DB mỗi lần | Đọc DB mỗi lần (một lookup PK); cache làm Tính thử mới dùng giá trị cũ | đọc DB mỗi lần | default: AC11 wording | no |
| Q7 | AC07 | Swagger "không đổi" mâu thuẫn route mới | — | Route cũ không đổi; route mới chỉ thêm operation | như đề xuất | ticket, phần gộp 113 | no |
| Q8 | AC01–AC05 | Dạng `before`/`after` | — | update: chỉ trường đổi; create: `after`; delete: `before`; mỗi bản ghi đổi một dòng | như đề xuất | ticket, Hành vi mong đợi | no |
| Q9 | AC01–AC05 | Tồn kho | — | Không ghi `audit_logs` | không ghi | user, 2026-12-07 | no |
| Q10 | AC06 | Khoá `category_languages` | A/B/C | A | A | user, 2026-12-07 | no |
| Q11 | AC10 | Lọc, phân trang audit log | — | `PaginationDto` như `GET /admin/orders`, mới nhất trước | như đề xuất | default: sibling answers (53) | no |
| Q12 | AC01–AC05, AC13 | Route ghi nhiều bản ghi (bật ngôn ngữ, lưu trữ SP) hoặc PATCH không đổi gì | — | Một dòng cho bản ghi đích của route; hệ quả kéo theo không ghi riêng; không đổi gì vẫn một dòng, diff `{}` | như đề xuất | ticket, Tiêu chí hoàn tất: đúng một dòng khi thành công | no |

New glossary terms: none (Cấu hình vận hành, Tính thử, Quyền đã có).

## 7. Source change history

—
