# Module `compliance`

> Trạng thái: **Đã chốt cho MVP**, trừ các mục **[Cần xác minh trước go-live]**. Nguồn nghiệp vụ: [`../../business/06-compliance.md`](../../business/06-compliance.md), US-1101, US-1102. Bảo mật: [`../05-auth-security.md`](../05-auth-security.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Lưu bằng chứng đồng ý xử lý dữ liệu và lựa chọn email marketing (CMP-01..03).
- Tiếp nhận và điều phối Yêu cầu xoá dữ liệu: kiểm tra điều kiện, gọi từng module ẩn danh phần dữ liệu của mình (CMP-05, CMP-06).
- Ghi lịch sử Staff xem dữ liệu cá nhân (CMP-07).
- Không tự sửa bảng của module khác: mỗi module sở hữu dữ liệu PII cung cấp hàm `anonymizeFor(subject)` idempotent ([`../02-modules.md`](../02-modules.md) §2).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.11](../11-database.md#411-compliance).

- `consents` — bằng chứng đồng ý, chỉ thêm
- `data_erasure_requests` — Yêu cầu xoá dữ liệu và tiến độ ẩn danh
- `data_access_logs` — nhật ký Staff xem dữ liệu cá nhân

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                                                                            | Gọi bởi                                                                                                                                                                                 | Ghi chú                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recordConsent({userId?, orderId?}, purpose, granted, channel)`                                                                | `auth` (đăng ký/Google mới: `signup`; bù đồng ý khi kích hoạt Tài khoản cũ: `account`), `ordering` (checkout, `channel = checkout`), chính module (`/me/consents`, `channel = account`) | `purpose` = `data_processing`/`marketing_email`; chỉ thêm dòng, không sửa; phiên bản chính sách do compliance lấy từ `PRIVACY_POLICY_VERSION` lúc ghi, caller không truyền (ADR 0030). Checkbox không tick sẵn là trách nhiệm frontend; backend từ chối đăng ký/đặt đơn nếu thiếu đồng ý `data_processing` (CMP-01) |
| `logAccess(staff, action, {subjectUserId?, orderId?, queryHmac?})` (`action` = `view_customer`/`view_order`/`search_by_phone`) | decorator/interceptor trên route back-office có PII; không ghi khi chỉ mở danh sách đơn                                                                                                 | Ghi bất đồng bộ được nhưng không mất (qua outbox)                                                                                                                                                                                                                                                                   |

Phần bằng chứng đồng ý được triển khai trước ở Ticket 103, không chờ toàn bộ Ticket 36. Client chỉ gửi `consent`; Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi (ADR 0030). Interface đọc bằng chứng chỉ trả thông tin cần xác định đồng ý `data_processing` của đúng Tài khoản; không coi lần đồng ý đã rút là còn hiệu lực.

Theo [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md), Auth gọi qua Port, adapter của compliance được ghép ở composition root và nhập vào transaction của Auth; không import ngược Nest module. Đây là ngoại lệ giới hạn cho bằng chứng đồng ý với quy tắc `administration` ở 02-modules §3. Các phần erasure/reporting/settings không thuộc ngoại lệ.

**Hiện trạng (Ticket 103).** Chỉ phần bằng chứng đồng ý `data_processing` có code, ở feature `compliance` của module `administration` (`src/modules/administration/compliance/`). Class công khai `AdministrationService` (`administration/services/administration.service.ts`) có ba hàm, thay cho `recordConsent(...)` tổng quát ở bảng trên:

- `hasDataProcessingConsent(userId)`: dòng `data_processing` mới nhất của Tài khoản (`created_at DESC, id DESC`) có `granted=true`. Đã rút đồng ý về sau thì không tính dòng `granted=true` cũ; đổi cấu hình phiên bản không làm bằng chứng cũ hết hiệu lực.
- `recordDataProcessingConsent(userId, channel)`: thêm một dòng `granted=true` với `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi; `channel` là `SIGNUP` hoặc `ACCOUNT`. Không có hàm sửa hay xoá.

`auth` gọi qua Port `ConsentEvidence`; `src/composition/consent-evidence.module.ts` ghép Port vào `AdministrationService`. Chưa có `marketing_email`, đồng ý lúc checkout, `/me/consents`, `ip_hmac` (luôn `null`), Yêu cầu xoá dữ liệu và `data_access_logs` (Ticket 36).

## 4. API

| Method  | Path                                                  | Actor    | Ghi chú                                                                                             |
| ------- | ----------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------- |
| `PATCH` | `/me/consents/marketing-email`                        | customer | Đổi lựa chọn marketing                                                                              |
| `POST`  | `/me/data-erasure-requests`                           | customer | US-1101 AC1                                                                                         |
| `GET`   | `/admin/data-erasure-requests`                        | staff    |                                                                                                     |
| `POST`  | `/admin/data-erasure-requests`                        | staff    | Tạo cho Khách vãng lai qua kênh hỗ trợ (`guest_phone`, `guest_order_code`, `channel`) (US-1101 AC5) |
| `POST`  | `/admin/data-erasure-requests/:id/verify` · `/reject` | staff    | Xác minh (`verified`, ghi `verified_by`) hoặc từ chối (`rejected`)                                  |
| `POST`  | `/admin/data-erasure-requests/:id/process`            | staff    | Bắt đầu xử lý (`processing`)                                                                        |
| `GET`   | `/admin/data-access-logs?subjectUserId=&orderId=`     | admin    | US-1102                                                                                             |

## 5. Luồng xoá dữ liệu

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

1. Điều kiện: mọi đơn liên quan ở `COMPLETED`/`CANCELLED`/`RETURNED_TO_SENDER` và không còn Hoàn tiền `requested` (US-1101 AC4). Yêu cầu của Khách hàng chỉ áp cho đơn đã gắn Tài khoản (AC5).
2. Worker gọi lần lượt `anonymizeFor` của `identity` (tên, email, SĐT; Tài khoản không đăng nhập được nữa — AC3; thu hồi mọi phiên), `ordering` (thông tin liên hệ, địa chỉ, email nhận hoá đơn — **giữ** tên công ty, MST, địa chỉ công ty), `fulfillment` (địa chỉ trong `creation_input`), `payments`/`fulfillment` (`raw_payload` có PII), `notifications` (`email_logs.recipient`, `amount`). Mỗi bước idempotent; tiến độ ghi vào `steps`.
3. Chỉ `completed` khi mọi bước thành công; bước lỗi giữ `processing` (CMP-05).

## 6. Sự kiện

Phát: `compliance.erasure-step-requested` (nội bộ, để worker chạy từng bước), `compliance.erasure-completed`. Lắng nghe: không.

## 7. Job

| Job                                                      | Tần suất                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| Thử lại bước ẩn danh lỗi; cảnh báo yêu cầu quá hạn xử lý | Mỗi giờ (thời hạn: **[Cần xác minh trước go-live]**, CMP-06) |

## 8. Bao phủ nghiệp vụ

CMP-01..07, US-1101, US-1102, business/06 §2, §5. CMP-08, CMP-09 là quy trình ngoài hệ thống. Hoá đơn (business/06 §3) thuộc `reporting`.

## 9. Câu hỏi mở

- Thời hạn xử lý yêu cầu xoá (CMP-06), thời hạn thông báo sự cố (CMP-09) — pháp chế chốt.
- Thời hạn lưu `raw_payload`, `creation_input`, địa chỉ trên Đơn hàng khi **không** có yêu cầu xoá (business/06 §5).
- `data_access_logs` có PII gián tiếp (`subject_user_id`, `order_id`) — thời hạn lưu của chính bảng này.
