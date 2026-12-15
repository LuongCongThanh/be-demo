# 101-back-office-customers: Quản lý Khách hàng ở back-office — Spec

|  |  |
| --- | --- |
| Ticket | [101](../../../docs/supporting/plan/tasks/todo/101-back-office-customers.md) |
| Linked docs | [business/08](../../../docs/canonical/business/08-customer-account.md) §4.1; US-1301, US-1302 ([business/03](../../../docs/canonical/business/03-user-stories.md)); [user-profile §4.6](../../../docs/canonical/architecture/modules/user-profile.md#46-back-office-quản-lý-shop-và-admin-khách-hàng-4); [business/02 §3.2](../../../docs/canonical/business/02-actors-permissions.md) |
| API contract | `docs/openapi/openapi.json`: thêm 4 route |
| External status | Ticket 94, 96, 97 đã xong; 104 còn việc lúc triển khai, phần code đã merge |

## 1. What the ticket does

Quản lý shop và Admin tìm, xem, khoá và mở khoá Tài khoản Khách hàng qua 4 route `/admin/customers` trong `user-profile`. Khoá và mở khoá gọi `AuthService` (Ticket 97). `user-profile` mở transaction và ghi audit trong đó. Ghi lịch sử truy cập (Ticket 116), Đã ẩn danh (114) và danh sách đơn (53) nằm ngoài ticket.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Hai Quyền mới `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW` / `_MANAGE`, có ở cả `STAFF` và `ADMIN` | local | — | enum + `STAFF_PERMISSIONS` | `src/security/contracts/` | — |
| AC02 | `GET /admin/customers`: phân trang, `q` khớp email (không phân biệt hoa thường) hoặc SĐT, lọc `status`; dòng `id, email, fullName, phone, status, createdAt` | local | — | route, query DTO, repo; điểm gọi lịch sử truy cập khi tìm theo SĐT | `user-profile` | — |
| AC03 | `GET /admin/customers/:id`: thêm `hasPassword`, `googleLinked`, lý do/người/thời điểm lần khoá gần nhất; không đơn, không địa chỉ; không phải Khách hàng `404` | local | — | route; đọc cách đăng nhập và Lần khoá qua `AuthService`; điểm gọi lịch sử truy cập | `user-profile`, `auth` | — |
| AC04 | `POST …/:id/disable { reason }` bắt buộc, trim, không rỗng; chỉ từ `PENDING`/`ACTIVE`; `AuthService.disableAccount` + audit cùng giao dịch; không gửi thư | local | — | route, DTO, service khoá dòng rồi kiểm trạng thái | `user-profile` | — |
| AC05 | `POST …/:id/enable`: chỉ từ `DISABLED`; có mật khẩu hoặc `google_subject` → `ACTIVE`, không → `PENDING`; ghi audit | local | — | route, service gọi `AuthService.enableAccount` | `user-profile` | — |
| AC06 | Sai trạng thái nguồn: `409` | local | — | `ConflictError` ở disable và enable | `user-profile` | — |
| AC07 | Test e2e theo danh sách của ticket (vai trò, 401 sau khoá, lỗi chung, quên mật khẩu, mở khoá hai nhánh, `400`, rollback audit, đồng thời) | local | — | `test/admin/user-profile/admin-customers.e2e-spec.ts` | `test/` | — |
| AC08 | OpenAPI có 4 route mới, không breaking | local | — | Swagger decorator, tag mới, `openapi:write` | `docs/openapi/` | — |

To code: AC01–AC08. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/customers` | new | query `page`, `limit`, `q?`, `status?`; trả trang dòng 6 trường | AC02 |
| `GET /admin/customers/:id` | new | 6 trường + `hasPassword`, `googleLinked`, `lastDisablement` (Q2, Q7) | AC03 |
| `POST /admin/customers/:id/disable` | new | body `{ reason }`; trả như chi tiết (Q4) | AC04, AC06 |
| `POST /admin/customers/:id/enable` | new | không body; trả như chi tiết (Q4) | AC05, AC06 |
| `AuthService` (nội bộ) | changed | thêm đọc Lần khoá gần nhất; `disableAccount`/`enableAccount` giữ nguyên | AC03 |

New errors to handle: `400` reason thiếu/rỗng; `403` thiếu Quyền; `404` không phải Khách hàng; `409` sai trạng thái nguồn.

## 4. Screens / modules

- `user-profile`: controller `admin/customers`, service khách hàng back-office, repo đọc danh sách/khoá dòng `CUSTOMER`. Không import `ordering`/`checkout`.
- `auth`: thêm một hàm đọc Lần khoá gần nhất trong `AuthService` và repo Lần khoá. Chỉ import qua `auth.service.ts` (luật 5 boundaries).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02 | Cách khớp `q` và khi nào là "tìm theo SĐT" | a) q dạng số → SĐT chứa q; khác → email chứa q (ci); b) luôn OR cả hai; c) khớp chính xác | a: tách rõ nhánh SĐT để gọi điểm ghi lịch sử | a: q dạng số/+/khoảng trắng/- → SĐT chứa q; khác → email chứa q (ci) | user, 2026-12-15 (G1) | no |
| Q2 | AC03 | "Người khoá" trả gì | a) `disabledBy: { id, email }`; b) chỉ id; c) id + fullName | a: CMS hiện được người khoá mà không cần gọi thêm | a: disabledBy { id, email } | user, 2026-12-15 (G1) | no |
| Q3 | AC02, AC03 | Dạng "điểm gọi" lịch sử truy cập cho 116 | a) port `PersonalDataAccessLog` + adapter no-op; b) method rỗng kèm comment trỏ 116 | a: 116 chỉ thay adapter, có test gọi đúng chỗ | a: port PersonalDataAccessLog + adapter no-op | user, 2026-12-15 (G1) | no |
| Q4 | AC04, AC05 | Body trả về của disable/enable | 200 + chi tiết / 204 | 200 + chi tiết Khách hàng như `GET :id` | 200 + chi tiết Khách hàng | default: sibling answer (`admin-staff` disable/enable) | no |
| Q5 | AC04 | Độ dài tối đa `reason` | — | 500 ký tự sau trim | 500 ký tự | default: sibling answer (`DisableStaffDto`) | no |
| Q6 | AC06 | Staff disable/enable idempotent; Khách hàng thì sao | idempotent / `409` | `409` theo ticket | `409` khi sai trạng thái nguồn | ticket AC06 (newer source wins) | no |
| Q7 | AC03 | Lần khoá gần nhất sau khi đã mở khoá | trả / null | Vẫn trả; `null` khi chưa từng bị khoá | Vẫn trả; `null` khi chưa từng khoá | default: wording "lần khoá gần nhất" | no |
| Q8 | AC02 | Thứ tự và giá trị lọc `status` | — | Mới nhất trước; một giá trị `PENDING`/`ACTIVE`/`DISABLED` | Mới nhất trước; một giá trị | default: sibling answer (`paginate` `NEWEST_FIRST`) | no |
| Q9 | AC03 | US-1301 AC2 và §4.6 có đơn đã gắn; US-1301 AC1 có Đã ẩn danh | làm / không | Không: CMS gọi `/admin/orders?customerId` (53); ẩn danh ở 114 | Không làm ở 101 | ticket "Ngoài phạm vi" (newer source wins) | no |
| Q10 | AC07 | US-1302 AC4 (khoá chặn giỏ/đặt đơn) | thêm test / không | Không: hệ quả của chặn đăng nhập, đã test qua 401 | Không thêm test | ticket phạm vi (newer source wins) | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: full — plan ở `101-back-office-customers-plan.md`.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
