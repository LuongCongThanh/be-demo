# Module `administration`

> Trạng thái: **Đã chốt cho MVP** cho cấu hình vận hành/audit (§1, Ticket 89); **Đã chốt cho MVP** cho tuân thủ (§2), trừ các mục **[Cần xác minh trước go-live]**. Hai phần là các feature của `administration`, không phải hai module độc lập. Ranh giới: [hệ thống](../01-system.md#6-danh-sách-module-mục-tiêu).

## 1. Cấu hình vận hành và audit

> Trạng thái phần này: **Đã chốt cho MVP**, đã triển khai ở Ticket 89 ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/03](../../business/03-user-stories.md) US-1002, [business/02](../../business/02-actors-permissions.md) §4.

### 1.1. Trách nhiệm

- Sở hữu: cấu hình vận hành sửa được (Phí ship dự phòng, ngưỡng miễn phí ship, hạn mức COD — BR-PAY-06) và audit log back-office.
- Không cấu hình được: thời gian Giữ hàng 15 phút và hạn link 10/7 phút (BR-INV-05) — hằng số trong code. Thông tin doanh nghiệp và chính sách là nội dung tĩnh của Frontend (business/06 §4).

### 1.2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.12](../11-database.md#412-admin-config).

- `settings` — giá trị cấu hình do Admin chỉnh: `key` text (PK), `value` jsonb, `updated_by`, `updated_at`. Service chỉ nhận ba key `shipping.fallback_fee`, `shipping.free_threshold`, `cod.max_order_total` (`settings/models/setting-keys.ts`); giá trị là số nguyên VND từ 0 tới `Number.MAX_SAFE_INTEGER`, sai thì `400`. Thiếu dòng thì dùng giá trị mặc định 30 000 / 500 000 / 10 000 000, đúng hằng số checkout dùng trước Ticket 89.

`audit_logs` (nhật ký thao tác back-office, [§4.1](../11-database.md#41-identity)) cũng thuộc module này.

### 1.3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                      | Dùng bởi                                                                                                                                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getOperationalSettings()` (đọc DB mỗi lần, không cache)                 | `checkout` qua Port `CheckoutSettings`, ghép ở `src/composition/checkout-settings.module.ts` ([ADR 0036](../../adr/0036-checkout-reads-settings-through-port.md)): phí dự phòng, ngưỡng miễn phí, hạn mức COD      |
| `audit(entry)` (Port `AuditLog` dùng chung, `src/infrastructure/audit/`) | Mọi thao tác **ghi** của module back-office, `identity` (CLI, `actor_user_id = null`). Lượt xem dữ liệu cá nhân không ghi ở đây mà ở `data_access_logs` (`compliance`), qua Port `DataAccessLog` dùng chung (§2.3) |

### 1.4. API

| Method  | Path                      | Actor | Ghi chú                                       |
| ------- | ------------------------- | ----- | --------------------------------------------- |
| `GET`   | `/admin/settings`         | admin | Xem giá trị cấu hình (US-1002 AC3)            |
| `PATCH` | `/admin/settings/:key`    | admin | Ghi audit với giá trị trước/sau (US-1002 AC1) |
| `GET`   | `/admin/settings/history` | admin | Xem lịch sử thay đổi cấu hình                 |
| `GET`   | `/admin/audit-logs`       | admin | Lọc theo actor, đối tượng, thời gian          |

Xem cấu hình và lịch sử cần Quyền `ADMINISTRATION_SETTINGS_VIEW`; sửa cần `ADMINISTRATION_SETTINGS_MANAGE` (tên chốt 2026-12-02). Xem audit log cần `ADMINISTRATION_AUDIT_LOG_VIEW` (Ticket 89 Q2). Chỉ Vai trò Admin có ba Quyền này.

`GET /admin/audit-logs` nhận `actorUserId`, `entityType`, `entityId`, `from` (tính cả), `to` (không tính), `page`, `limit`; mọi điều kiện là AND, mới nhất trước. Đọc không ghi audit. `GET /admin/settings/history` là các dòng `entity_type = setting`, mỗi dòng `{ key, before, after, actorUserId, changedAt }`; `before`/`after` là `null` khi lần sửa giữ nguyên giá trị.

### 1.5. Luồng

Sửa cấu hình: một transaction khoá dòng của key (tạo dòng mặc định nếu chưa có), cập nhật `settings` và ghi một dòng `audit_logs` (`action = setting.update`, `entity_id` = key, `before`/`after` = `{ value }`). Không có cache. Giá trị mới chỉ áp dụng cho Tính thử tạo sau đó: ba giá trị thuộc fingerprint của Tính thử, nên Tính thử cũ đặt đơn bị `409` (ADR 0013, ADR 0036).

### 1.6. Sự kiện

Không phát, không nghe.

### 1.7. Job

Không có. Thời hạn lưu audit log theo [business/06](../../business/06-compliance.md) §5.

### 1.8. Bao phủ

US-1002; business/02 §4; BR-PAY-06; [Ticket 89 (gộp 113)](../../../supporting/plan/tasks/done/89-back-office-audit-and-settings.md).

### 1.9. Câu hỏi mở

Không còn câu hỏi mở cho MVP. Quản lý shop không xem `/admin/settings` hay `/admin/audit-logs` (chốt 2026-12-02, Ticket 36; triển khai ở Ticket 89, gộp 113).

## 2. Tuân thủ và dữ liệu cá nhân

> Trạng thái phần này: **Đã chốt cho MVP**, trừ các mục **[Cần xác minh trước go-live]**. Nguồn nghiệp vụ: [`../../business/06-compliance.md`](../../business/06-compliance.md), US-1101, US-1102. Bảo mật: [`../05-auth-security.md`](../05-auth-security.md). Bảng: [`../11-database.md`](../11-database.md).

### 2.1. Trách nhiệm

- Lưu bằng chứng đồng ý xử lý dữ liệu và lựa chọn email marketing (CMP-01..03).
- Tiếp nhận và điều phối Yêu cầu xoá dữ liệu: kiểm tra điều kiện, gọi từng module ẩn danh phần dữ liệu của mình (CMP-05, CMP-06).
- Ghi lịch sử Staff xem dữ liệu cá nhân (CMP-07).
- Không tự sửa bảng của module khác: mỗi module sở hữu dữ liệu PII cung cấp hàm `anonymizeFor(subject)` idempotent ([`../01-system.md`](../01-system.md#7-quyền-sở-hữu-dữ-liệu) §7).

### 2.2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.11](../11-database.md#411-compliance).

- `consents` — bằng chứng đồng ý, chỉ thêm
- `data_erasure_requests` — Yêu cầu xoá dữ liệu và tiến độ ẩn danh
- `data_access_logs` — nhật ký Staff xem dữ liệu cá nhân

### 2.3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                                                                                               | Gọi bởi                                                                                                                                       | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recordConsent({userId?, orderId?}, purpose, granted, channel)`                                                                                   | `auth` (đăng ký/Google mới: `signup`; bù đồng ý khi kích hoạt Tài khoản cũ: `account`), hồ sơ Tài khoản (`/me/consents`, `channel = account`) | `purpose` = `data_processing`/`marketing_email`; chỉ thêm dòng, không sửa; phiên bản chính sách do compliance lấy từ `PRIVACY_POLICY_VERSION` lúc ghi, caller không truyền (ADR 0030). Với lần ghi mới, chỉ ghi đồng ý gắn Tài khoản; `orderId` chỉ giữ bằng chứng lịch sử, kênh `checkout` đã bỏ (Ticket 105). Marketing là lựa chọn riêng; backend từ chối tạo/kích hoạt Tài khoản nếu thiếu `data_processing` (CMP-01); không ghi consent mới ở checkout (ADR 0027) |
| `DataAccessLog.record(entry)` (Port dùng chung, `src/infrastructure/data-access-log/`; `action` = `VIEW_CUSTOMER`/`VIEW_ORDER`/`SEARCH_BY_PHONE`) | service của route back-office có PII (`user-profile`, `checkout`); không ghi khi chỉ mở danh sách đơn                                         | Ghi đồng bộ, `await` trước khi trả: ghi lỗi thì request lỗi, không trả dữ liệu (Ticket 116 Q3). Adapter chỉ lưu HMAC của SĐT đã tìm                                                                                                                                                                                                                                                                                                                                    |

Phần bằng chứng đồng ý được triển khai trước ở Ticket 103, không chờ các task 112–117 của Ticket 36. Client chỉ gửi lựa chọn; Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi (ADR 0030). Interface đọc bằng chứng chỉ trả thông tin cần xác định đồng ý `data_processing` của đúng Tài khoản; không coi lần đồng ý đã rút là còn hiệu lực.

Theo [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md), Auth gọi qua Port, adapter của compliance được ghép ở composition root và nhập vào transaction của Auth; không import ngược Nest module. Đây là ngoại lệ giới hạn cho bằng chứng đồng ý với quy tắc `administration` ở [hệ thống §8](../01-system.md#8-quy-tắc-phụ-thuộc). Các phần erasure/reporting/settings không thuộc ngoại lệ.

**Hiện trạng (Ticket 103).** Chỉ phần bằng chứng đồng ý `data_processing` có code, ở feature `compliance` của module `administration` (`src/modules/administration/compliance/`). Class công khai `AdministrationService` (`administration/services/administration.service.ts`) có ba hàm, thay cho `recordConsent(...)` tổng quát ở bảng trên:

- `hasDataProcessingConsent(userId)`: dòng `data_processing` mới nhất của Tài khoản (`created_at DESC, id DESC`) có `granted=true`. Đã rút đồng ý về sau thì không tính dòng `granted=true` cũ; đổi cấu hình phiên bản không làm bằng chứng cũ hết hiệu lực.
- `recordDataProcessingConsent(userId, channel)`: thêm một dòng `granted=true` với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi; `channel` là `SIGNUP` hoặc `ACCOUNT`. Không có hàm sửa hay xoá.

`auth` gọi qua Port `ConsentEvidence`; `src/composition/consent-evidence.module.ts` ghép Port vào `AdministrationService`. Chưa có `ip_hmac` (luôn `null`) và Yêu cầu xoá dữ liệu (`114`, `115`).

**Hiện trạng (Ticket 112).** Lựa chọn email marketing là dòng `marketing_email` riêng của `consents`, không có cột trên `users`. `AdministrationService` và Port `ConsentEvidence` thêm hai hàm:

- `hasMarketingDecision(userId)`: Tài khoản đã có dòng `marketing_email` nào chưa, nhận hay từ chối đều tính.
- `recordMarketingChoice(userId, granted, channel)`: thêm một dòng với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi.

`auth` ghi lựa chọn khi client gửi `marketingConsent`: đăng ký email chỉ khi tạo Tài khoản mới (`SIGNUP`); Google tạo mới ghi `SIGNUP`, Tài khoản đã có mà chưa chọn ghi `ACCOUNT`, đã chọn thì giữ nguyên. Vắng field thì không ghi. `compliance/storefront/` có `GET`/`PATCH /me/consents/marketing-email` (§2.4.1) dùng `ConsentService` trực tiếp, không qua Port. Checkout không nhận field này; MVP không gửi email marketing.

**Hiện trạng (Ticket 116).** `data_access_logs` ghi qua Port `DataAccessLog` dùng chung như `AuditLog`, nên `user-profile` và `checkout` không phụ thuộc `administration` (không thêm ngoại lệ ở [hệ thống §8](../01-system.md#8-quy-tắc-phụ-thuộc)). Điểm ghi: `GET /admin/customers/:id` (`VIEW_CUSTOMER`, `subject_user_id` = Khách hàng), `GET /admin/orders/:id` (`VIEW_ORDER`, `order_id` và `subject_user_id` = chủ đơn, `null` với đơn lịch sử chưa gắn), `q` là SĐT ở `GET /admin/customers` và `GET /admin/orders` (`SEARCH_BY_PHONE`, `query_hmac` = HMAC-SHA256 của số đã bỏ khoảng trắng và `-`, khoá `PII_HMAC_SECRET`). Ghi cho mọi người dùng back-office, cả Admin. Không ghi: danh sách không `q`, `q` là email hoặc Mã đơn, khoá/mở khoá Khách hàng, chuyển trạng thái đơn. `ip_hmac` luôn `null`. `compliance/` đọc bảng cho `GET /admin/data-access-logs`. Không thêm luồng đồng ý checkout; bằng chứng checkout cũ được giữ như dữ liệu lịch sử.

### 2.4. API

#### 2.4.1. Đồng ý email marketing

| Method  | Path                           | Actor    | Ghi chú                                                                                                                                |
| ------- | ------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/me/consents/marketing-email` | customer | `{ granted, decidedAt }` của dòng mới nhất; chưa chọn → cả hai `null`                                                                  |
| `PATCH` | `/me/consents/marketing-email` | customer | Body `{ granted: boolean }`; đổi giá trị thêm một dòng kênh `ACCOUNT`, gửi lại đúng giá trị đang có thì không thêm; response như `GET` |

Không đăng nhập → 401; Tài khoản nội bộ → 403. Client không gửi phiên bản chính sách (field lạ → 400).

#### 2.4.2. Yêu cầu xoá dữ liệu

| Method | Path                                                            | Actor        | Ghi chú                                                                            |
| ------ | --------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| `POST` | `/me/data-erasure-requests`                                     | customer     | US-1101 AC1                                                                        |
| `GET`  | `/admin/data-erasure-requests`                                  | staff, admin |                                                                                    |
| `POST` | `/admin/data-erasure-requests`                                  | staff, admin | Tạo yêu cầu hỗ trợ cho `subject` `account` (kèm `userId`) hoặc `legacy_orders`     |
| `POST` | `/admin/data-erasure-requests/:id/verify`                       | staff, admin | Xác minh người yêu cầu của yêu cầu `account` (`verified`, ghi `verified_by`)       |
| `PUT`  | `/admin/data-erasure-requests/:id/orders/:orderId/verification` | staff, admin | Backend tự đối chiếu từng đơn của yêu cầu `legacy_orders`; chỉ hồ sơ khớp được lưu |
| `POST` | `/admin/data-erasure-requests/:id/reject`                       | staff, admin | Body `{ reason }`, bắt buộc không rỗng sau trim; lưu lý do và audit                |
| `POST` | `/admin/data-erasure-requests/:id/process`                      | staff, admin | Bắt đầu xử lý (`processing`)                                                       |

Body ghi rõ chủ thể: `{ subject: 'account', userId }` cho yêu cầu hỗ trợ Tài khoản; `{ subject: 'legacy_orders' }` cho yêu cầu đơn lịch sử, không nhận `userId`. Cả hai dùng `channel = support`. Không nhận mã đơn, số điện thoại hoặc giá trị đối chiếu khi tạo yêu cầu. Yêu cầu Tài khoản phải qua `POST .../:id/verify`; yêu cầu lịch sử chỉ thêm từng đơn qua `PUT .../:id/orders/:orderId/verification`.

`PUT .../verification` nhận `{ orderCode, phoneAtOrder, privateDetail: { type, value } }` và trả `{ orderId, matched }`. Quy tắc đối chiếu theo CMP-05.9; phần dưới là chi tiết hợp đồng. Backend tự so khớp mã đơn, số điện thoại lúc đặt và một chi tiết không công khai với dữ liệu của `:orderId`; không nhận cờ kết quả do client tự khai. `type` phải là loại chi tiết không công khai được hỗ trợ. Backend chỉ giữ các kết quả khớp, loại chi tiết, người và thời điểm của hồ sơ đạt; chỉ dùng `orderCode`, `phoneAtOrder` và `privateDetail.value` trong bộ nhớ để đối chiếu, không lưu hoặc ghi giá trị thô của cả ba vào cơ sở dữ liệu, audit, log, trace hay thông báo lỗi. Chỉ khi cả ba kết quả đều đạt mới tạo liên kết bất biến; lần gọi lại cho cùng kết quả trả lại cùng kết quả, còn kết quả khác cho liên kết đã tạo trả `409`. Kết quả không đạt vẫn trả `200` với `matched: false`, không phải mã lỗi; audit chỉ ghi nhận tổng quát hồ sơ bị loại. Yêu cầu lịch sử có ít nhất một liên kết đạt mới được xử lý; nếu không có liên kết đạt, Staff từ chối yêu cầu với lý do.

#### 2.4.3. Lịch sử truy cập dữ liệu

| Method | Path                                                                             | Actor | Ghi chú                                                                                                                                           |
| ------ | -------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/admin/data-access-logs?staffUserId=&action=&subjectUserId=&orderId=&from=&to=` | admin | US-1102; `ADMINISTRATION_DATA_ACCESS_LOG_VIEW`; phân trang, mới nhất trước; không trả `query_hmac`, `ip_hmac`; đọc log không ghi log (Ticket 116) |

### 2.5. Luồng xoá dữ liệu

```mermaid
stateDiagram-v2
    [*] --> received: Nhận yêu cầu (ghi received_at)
    received --> verified: Staff xác minh (verified_by; Khách hàng đăng nhập coi như đã xác minh)
    received --> rejected: Xác minh thất bại
    verified --> verified: Còn đơn chưa ở trạng thái cuối / còn Hoàn tiền requested
    verified --> processing: Staff xử lý, điều kiện đủ
    processing --> processing: Một bước lỗi → retry + cảnh báo
    processing --> completed: Mọi bước bắt buộc thành công (ghi completed_at)
```

1. Điều kiện: mọi đơn liên quan ở `COMPLETED`/`CANCELLED`/`RETURNED_TO_SENDER` và không còn Hoàn tiền `requested` (US-1101 AC4). Yêu cầu trong tài khoản áp cho mọi đơn gắn với Tài khoản; yêu cầu hỗ trợ cho Đơn hàng lịch sử chưa gắn áp cho mọi hồ sơ được xác minh thuộc cùng người yêu cầu (CMP-05.7, CMP-05.9).
2. Worker gọi lần lượt `anonymizeFor` của `identity` (tên, email, SĐT; Tài khoản không đăng nhập được nữa — AC3; thu hồi mọi phiên), `ordering` (thông tin liên hệ, địa chỉ, email nhận hoá đơn — **giữ** tên công ty, MST, địa chỉ công ty), `fulfillment` (địa chỉ trong `creation_input`), `payments`/`fulfillment` (`raw_payload` có PII), `notifications` (`email_logs.recipient`, `amount`). Mỗi bước idempotent; tiến độ ghi vào `steps`.
3. Chỉ `completed` khi mọi bước thành công; bước lỗi giữ `processing` (CMP-05).

Với yêu cầu hỗ trợ lịch sử, không có subject Tài khoản: chỉ lưu liên kết riêng tới từng Đơn hàng đã xác minh đạt trong `data_erasure_request_orders`, không suy rộng từ số điện thoại. Hồ sơ không đạt không được lưu trong bảng này; audit không chứa dữ liệu đối chiếu. Ẩn danh theo cùng điều kiện lưu trữ CMP-05.2–05.5; không tạo hay liên kết Tài khoản. Trạng thái của Yêu cầu chỉ chuyển sang `verified` khi ít nhất một đơn đạt; yêu cầu của Tài khoản được xác minh riêng qua `POST .../:id/verify`.

### 2.6. Sự kiện

Phát: `compliance.erasure-step-requested` (nội bộ, để worker chạy từng bước), `compliance.erasure-completed`. Lắng nghe: không.

### 2.7. Job

| Job                                                      | Tần suất                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| Thử lại bước ẩn danh lỗi; cảnh báo yêu cầu quá hạn xử lý | Mỗi giờ (thời hạn: **[Cần xác minh trước go-live]**, CMP-06) |

### 2.8. Bao phủ nghiệp vụ

CMP-01..07, US-1101, US-1102, business/06 §2, §5. CMP-08, CMP-09 là quy trình ngoài hệ thống. Hoá đơn (business/06 §3) thuộc `reporting`.

### 2.9. Câu hỏi mở

- Thời hạn xử lý yêu cầu xoá (CMP-06), thời hạn thông báo sự cố (CMP-09) — pháp chế chốt.
- Thời hạn lưu `raw_payload`, `creation_input`, địa chỉ trên Đơn hàng khi **không** có yêu cầu xoá (business/06 §5).
- `data_access_logs` có PII gián tiếp (`subject_user_id`, `order_id`) — thời hạn lưu của chính bảng này.
