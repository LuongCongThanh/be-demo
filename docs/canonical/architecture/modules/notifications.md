# Module `notifications`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §10, [`../../business/06-compliance.md`](../../business/06-compliance.md) §5. Kỹ thuật: [outbox](../04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện), [ADR 0007](../../adr/0007-outbox-done-means-downstream-ack.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Lắng nghe domain event và gửi email giao dịch đúng danh sách BR-NTF-01, đúng ngôn ngữ (BR-NTF-02); MVP không gửi email marketing (CMP-03).
- Ghi `email_logs`, chống gửi trùng, ẩn PII sau 90 ngày.
- Không module nghiệp vụ nào phụ thuộc vào `notifications` để hoàn thành transaction ([`../01-system.md`](../01-system.md#8-quy-tắc-phụ-thuộc) §8). Gửi email thất bại không làm hỏng đơn.
- Hạ tầng outbox (`outbox_events`, dispatcher, quét kẹt) là dùng chung; hợp đồng giao nhận và lịch chạy ở [luồng dữ liệu §10–12](../04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện). Module này chỉ sở hữu việc gửi và nhật ký email.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.10](../11-database.md#410-notifications).

- `outbox_events` — nguồn sự kiện dùng chung, notifications tiêu thụ nhưng không sở hữu
- `email_logs` — nhật ký gửi email, chống gửi trùng

## 3. Email theo sự kiện

| Sự kiện                                                                      | Email                                               | Ghi chú                                                      |
| ---------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| `ordering.order-placed`                                                      | Đặt đơn thành công                                  | Chỉ COD (T2)                                                 |
| `ordering.order-paid`                                                        | Thanh toán thành công                               | T3                                                           |
| `ordering.order-cancelled`                                                   | Đơn đã huỷ                                          | Không gửi cho T4/T5 — đơn online chưa thanh toán (BR-NTF-01) |
| `fulfillment.shipment-created`                                               | Đơn đang được giao                                  | T10                                                          |
| `fulfillment.shipment-delivered`                                             | Đã giao                                             | T11                                                          |
| `refunds.refund-recorded`                                                    | Hoàn tiền được ghi nhận                             | US-605                                                       |
| `ordering.unexpected-payment-received`                                       | Tiền sẽ được hoàn (kèm "đơn đã hết hạn" nếu đã huỷ) | Ngoại lệ BR-NTF-01, business/05 §4.1                         |
| `identity.email-verification-requested`, `identity.password-reset-requested` | Email tài khoản                                     | US-501, US-503                                               |

Ngôn ngữ: `users.locale` của Khách hàng. Tên Sản phẩm luôn tiếng Việt (bản chụp trên Dòng đơn hàng).

## 4. Luồng

```mermaid
sequenceDiagram
    participant D as Outbox dispatcher
    participant Q as BullMQ
    participant N as notifications
    participant DB as PostgreSQL
    participant M as Mailer

    D->>DB: đọc outbox pending
    D->>Q: enqueue (jobId = event_id)
    D->>DB: enqueued
    Q->>N: job
    N->>DB: đọc đơn/người nhận; đã có email_logs sent cho outbox_event_id + template → dừng
    alt không còn đúng (vd. trạng thái đơn đã đổi) / không có email
        N->>DB: email_logs cancelled, outbox done
    else
        N->>M: send(template, locale)
        alt OK
            N->>DB: email_logs sent, outbox done
        else lỗi tạm thời
            N->>Q: retry backoff
        else lỗi vĩnh viễn / hết retry
            N->>DB: email_logs failed, outbox failed + cảnh báo
        end
    end
```

Chống gửi trùng: BullMQ `jobId = event_id` + UK `(outbox_event_id, template)` trên `email_logs`. `outbox done` chỉ đặt **sau** khi email đã gửi hoặc đã kết luận (ADR 0007).

## 5. API

Không có API storefront. Back-office: `GET /api/v1/admin/email-logs?orderId=` (staff) để tra cứu email đã gửi cho đơn — mỗi lần mở được ghi `data_access_logs` (`action = view_order`, `order_id`) vì có địa chỉ nhận (CMP-07, module `compliance`).

## 6. Sự kiện

Lắng nghe: bảng §3. Phát: không.

## 7. Job

Worker gửi email theo outbox; job mỗi ngày ẩn `email_logs.recipient`, `amount` sau 90 ngày (§10.2). Dispatcher, quét kẹt và dọn outbox là hạ tầng dùng chung, theo [lịch job](../04-data-flows.md#12-job-định-kỳ).

## 8. Bao phủ nghiệp vụ

BR-NTF-01..03, business/06 §5 (EmailLog, outbox), US-605 AC1; ADR 0003, 0007, 0008.

## 9. Câu hỏi mở

- Chọn email provider (SMTP hay API) và cách nhận bounce để đánh dấu lỗi vĩnh viễn.
- Email marketing (CMP-03) ngoài MVP — chỉ lưu lựa chọn, không gửi.

## 10. Adapter email và nhật ký gửi

### 10.1. Gửi email

- Chỉ các sự kiện ở BR-NTF-01 sinh email. Ngôn ngữ theo Khách hàng đã chọn; tên Sản phẩm luôn tiếng Việt (BR-NTF-02). MVP không gửi email marketing (CMP-03).
- Provider email (SMTP/API) đứng sau adapter email (`Mailer` trong thiết kế), chạy trong worker. Retry với backoff; lỗi vĩnh viễn (địa chỉ không hợp lệ) không retry. Trạng thái `sent`/`failed`/`cancelled` ghi vào nhật ký bên dưới. Đây là luồng mục tiêu; email xác thực hiện gửi đồng bộ qua `infrastructure/mail`; outbox và worker đã có ([Ticket 125](../../../supporting/plan/tasks/done/125-transactional-outbox.md)) nhưng chưa có consumer email (email theo vòng đời đơn: [Ticket 35](../../../supporting/plan/tasks/todo/35-order-notifications.md)).

### 10.2. Nhật ký email (`email_logs`)

Mỗi email có một bản ghi `email_logs`: `outbox_event_id`, `order_id`, `template`, `locale`, `recipient`, `amount`, `status` (`sent`, `failed`, `cancelled`), `attempts`, `last_error`, `sent_at`. Chống gửi trùng: BullMQ `jobId = event_id` + UK `(outbox_event_id, template)` trên `email_logs`.

- `cancelled`: email không còn đúng lúc gửi (vd. đơn đã đổi trạng thái trước khi worker chạy).
- Sau **90 ngày** kể từ trạng thái cuối, job dọn dẹp **đặt `recipient`, `amount` = null**, giữ phần còn lại để thống kê (business/06 mục 5).
