# 116-personal-data-access-logs: Ghi lịch sử truy cập dữ liệu cá nhân — Spec

|  |  |
| --- | --- |
| Ticket | [116](../../../docs/supporting/plan/tasks/todo/116-personal-data-access-logs.md) |
| Linked docs | US-1102, US-1301 AC4, CMP-07, `modules/administration.md` §2, `11-database.md` §4.11 `data_access_logs`, `08-customer-account.md` §3 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Mỗi lần người dùng back-office mở chi tiết Khách hàng, mở chi tiết Đơn hàng hoặc tìm theo số điện thoại (Khách hàng hoặc Đơn hàng), hệ thống ghi một dòng `data_access_logs`: ai, lúc nào, dữ liệu của ai; số điện thoại chỉ lưu HMAC. Admin đọc và lọc lịch sử qua `GET /admin/data-access-logs`. Ticket 101 đã để port `PersonalDataAccessLog` (adapter no-op) ở `user-profile`; ticket này thay adapter và thêm điểm ghi ở `checkout`. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Ghi Staff, thời điểm và đối tượng dữ liệu khi mở chi tiết Khách hàng, mở chi tiết Đơn hàng hoặc tìm theo số điện thoại | local | — | ghi ở `GET /admin/customers/:id`, `GET /admin/orders/:id`, `q` SĐT của hai route danh sách | user-profile, checkout | — |
| AC02 | Không ghi khi chỉ mở danh sách đơn hoặc tìm theo email | local | — | danh sách không `q`, `q` email hoặc Mã đơn, khoá/mở khoá, chuyển trạng thái đơn không ghi | user-profile, checkout | — |
| AC03 | Tìm theo số điện thoại chỉ lưu HMAC, không lưu số điện thoại thô | local | — | `query_hmac` = HMAC-SHA256 của SĐT đã chuẩn hoá, khoá bí mật riêng | infrastructure | — |
| AC04 | Log chi tiết Khách hàng trỏ đến Tài khoản; log chi tiết Đơn hàng trỏ đến đơn và Tài khoản đã đặt nếu có | local | — | `subject_user_id`, `order_id` | user-profile, checkout | — |
| AC05 | Admin đọc và lọc được lịch sử truy cập; quyền xem log không làm lộ dữ liệu ngoài phạm vi được phép | local | — | `GET /admin/data-access-logs`, Quyền riêng chỉ Admin, response không có HMAC | administration/compliance | — |
| AC06 | Kiểm thử các điểm ghi log, các trường hợp không ghi và không mất log khi ghi bất đồng bộ | local | — | unit + e2e; ghi lỗi thì request lỗi, không trả dữ liệu | test | — |

To code: AC01–AC06. Tài liệu canonical (administration, user-profile, ordering, 05, 11, 12, traceability CMP-07/US-1102) đi cùng AC mô tả chúng. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/customers/:id`, `GET /admin/customers?q=` | changed (nội bộ) | không đổi hình dạng; ghi log | AC01–AC04 |
| `GET /admin/orders/:id`, `GET /admin/orders?q=` | changed (nội bộ) | không đổi hình dạng; ghi log | AC01–AC04 |
| `GET /admin/data-access-logs` | new | lọc `staffUserId`, `action`, `subjectUserId`, `orderId`, `from`, `to`; phân trang, mới nhất trước; dòng `{ id, staffUserId, action, subjectUserId, orderId, createdAt }` | AC05 |

New errors to handle: `403` thiếu Quyền đọc log; `500` khi không ghi được log (route đọc PII không trả dữ liệu).

## 4. Screens / modules

- `infrastructure/data-access-log/` (Q1): Port `DataAccessLog.record(entry)` + adapter Prisma tính HMAC; theo mẫu `AuditLog`.
- `user-profile`: adapter thật của `PersonalDataAccessLog` gọi `DataAccessLog`; nơi gọi giữ nguyên (101 Q3).
- `checkout`: `AdminOrdersService` thêm hàm xem có ghi log; `StaffOrderTransitionsService` vẫn dùng hàm `get` không ghi (Q9).
- `administration/compliance`: đọc `data_access_logs`, controller `admin/data-access-logs`.
- Prisma: bảng `data_access_logs`, enum `DataAccessAction` (`VIEW_CUSTOMER`, `VIEW_ORDER`, `SEARCH_BY_PHONE`).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01, AC04 | Module nào ghi `data_access_logs` khi người gọi ở user-profile và checkout | A Port chung ở `infrastructure/` như `AuditLog`; B Port mỗi module ghép vào administration + ADR | A: không mở ngoại lệ phụ thuộc thứ ba vào administration | A: Port chung DataAccessLog ở src/infrastructure/data-access-log/ | user, 2026-12-22 (G1) | no |
| Q2 | AC03 | Khoá HMAC | A biến mới `PII_HMAC_SECRET` bắt buộc ≥ 32 ký tự; B dùng lại khoá JWT | A: 05-auth-security §7 đòi khoá HMAC log tách riêng | A: PII_HMAC_SECRET bắt buộc ≥ 32; agent thêm giá trị vào .env/.env.test local | user, 2026-12-22 (G1) | no |
| Q3 | AC06 | "Ghi bất đồng bộ không mất" khi chưa có outbox | A ghi đồng bộ trước khi trả; lỗi → 500; B ghi nền sau response | A: không mất log, không trả PII khi không ghi được | A: ghi đồng bộ trước khi trả; ghi lỗi → request lỗi | user, 2026-12-22 (G1) | no |
| Q4 | AC01, AC02 | `q` của danh sách đơn là SĐT khi nào | — | `q` không có chữ cái (số, `+`, khoảng trắng, `-`) là SĐT; có chữ là Mã đơn, không ghi | như đề xuất | default: sibling answers (101 `classifySearch`) | no |
| Q5 | AC03 | Chuẩn hoá SĐT trước HMAC | — | Bỏ khoảng trắng và `-` như 101, để cùng số ở hai route ra cùng HMAC | như đề xuất | default: sibling answers (101) | no |
| Q6 | AC04 | Đơn lịch sử chưa gắn Tài khoản | — | `subject_user_id` = `customerId` của đơn, null nếu chưa gắn | như đề xuất | ticket AC04 "nếu có" | no |
| Q7 | AC05 | Tên Quyền đọc | — | `ADMINISTRATION_DATA_ACCESS_LOG_VIEW`, chỉ Admin | như đề xuất | default: sibling answers (89 Q2); administration.md §2.4.3 actor admin | no |
| Q8 | AC05 | Lọc, phân trang, cột trả về | — | `PaginationDto`, mới nhất trước; không trả `query_hmac`/`ip_hmac`; đọc log không ghi log | như đề xuất | default: sibling answers (89 Q11) | no |
| Q9 | AC02 | Route trả chi tiết nhưng không phải lượt xem | — | Khoá/mở khoá Khách hàng, xác nhận/đóng gói/huỷ đơn (đơn lẻ, hàng loạt) không ghi | như đề xuất | default: retro 2026-12-15 L2; 101 Q3 | no |
| Q10 | AC01 | `ip_hmac` | — | Cột cho phép null, luôn null như bằng chứng đồng ý | như đề xuất | default: 12-configuration (Ticket 103) | no |
| Q11 | AC01 | Admin mở chi tiết có ghi không | A ghi mọi người dùng back-office; B chỉ Quản lý shop | A: CMP-07 cần biết ai xem; `staff_user_id` nhận cả Admin | A: ghi mọi người dùng back-office, cả Admin | user, 2026-12-22 (G1) | no |
| Q12 | AC01, AC04 | Bảng và ràng buộc | — | Theo 11-database §4.11: FK users RESTRICT, FK orders, index staff/subject/order/created_at | như đề xuất | 11-database.md §4.11 | no |

New glossary terms: Lịch sử truy cập (đã dùng trong business/08; kiểm GLOSSARY ở plan).

## 7. Source change history

—
