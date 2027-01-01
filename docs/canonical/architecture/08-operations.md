# 08. Vận hành, triển khai và yêu cầu phi chức năng

> Trạng thái: **Đã chốt cho MVP** cho giám sát và triển khai (§1–13); **Nháp** cho NFR (§14–20). Các con số Giả định là mục tiêu cần đo, không phải cam kết SLA. Liên quan: [04-data-flows.md](04-data-flows.md), [05-auth-security.md](05-auth-security.md), [ADR 0008](../adr/0008-redis-outage-degrades-not-unready.md).

Mục tiêu: luôn trả lời được "tiền và tồn kho của đơn này đang ở đâu" và phát hiện sớm việc kẹt trước khi Người mua báo.

## 1. Log

- **JSON có cấu trúc**, một dòng một sự kiện: `timestamp`, `level`, `request_id`, `module`, `message`, ngữ cảnh (order_id, payment_id…).
- `request_id` lấy từ header `X-Request-Id` hoặc sinh mới, lan truyền qua `AsyncLocalStorage` tới mọi log trong request; job/consumer dùng `event_id`/`job_id` làm correlation id và mang theo `request_id` gốc nếu có.
- Mức log theo lỗi (5xx, 4xx): [error-logging-conventions.md §3](../conventions/error-logging-conventions.md#3-log-level--khi-nào-log-gì).
- **Che PII** (email, SĐT, địa chỉ, tên) trước khi ghi; IP chỉ ghi dạng HMAC ([05-auth-security.md](05-auth-security.md) mục 8). Lưu 30 ngày (business/06 mục 5).
- Lỗi gửi về Sentry với data scrubbing bắt buộc bật.

**As-built:** log hiện **không** phải JSON. `AppLogger` (`src/infrastructure/observability/logging/app-logger.ts`) là `ConsoleLogger` của Nest với định dạng text mặc định, chỉ thêm tiền tố `[requestId]` vào message khi đang trong một request (`RequestContext`, `AsyncLocalStorage`). Ví dụ: `[Nest] 46792 - … LOG [MailService] [922cba7c-…] …`. Đã có: `X-Request-Id` nhận từ upstream hoặc sinh mới ([03-api.md §1](03-api.md#1-request-pipeline)), chỉ log lỗi ≥ 500 trong `AllExceptionsFilter`. Chưa có: field có cấu trúc (`module`, `order_id`…), che PII tập trung, IP dạng HMAC, Sentry, thời hạn lưu log. Metric hiện có: `GET /metrics` (prom-client) với `http_requests_total` và `http_request_duration_seconds` theo `method`, `route`, `status_code`.

**Audit log** (khác log ứng dụng, lưu trong DB): mọi thao tác ghi back-office — ai, lúc nào, trước/sau (business/02 mục 4), điều chỉnh Tồn kho (BR-INV-09), chuyển trạng thái Đơn, Hoàn tiền.

## 2. Metric

| Nhóm       | Metric                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP       | Latency P50/P95/P99 theo route, tỷ lệ lỗi 5xx, số request                                                                                |
| Checkout   | Số đơn tạo, số lần từ chối vì Tính thử lệch (BR-ORD-07), vì hết hàng (BR-INV-06)                                                         |
| Thanh toán | IPN nhận/lỗi chữ ký/trùng; Thanh toán treo chờ đối soát; số đơn hết hạn T4                                                               |
| Tồn kho    | Số Giữ hàng đang hiệu lực, Giữ hàng hết hạn                                                                                              |
| Async      | Độ dài queue, job thất bại, outbox `pending`/`enqueued` theo tuổi, inbox chưa áp dụng (`applied_at`/`processed_at` null) và đã ngừng thử |
| Hạ tầng    | CPU, bộ nhớ, số kết nối PostgreSQL đang dùng/chờ, bộ nhớ Redis                                                                           |

Xuất theo chuẩn Prometheus (OpenTelemetry metrics).

Đã có cho outbox (Ticket 125), trên `/metrics` của API, đọc PostgreSQL lúc scrape vì worker không có cổng HTTP: `outbox_events_failed` (số dòng `FAILED`), `outbox_oldest_pending_age_seconds` (tuổi dòng `PENDING` cũ nhất) và `outbox_enqueued_overdue_seconds` (dòng `ENQUEUED` quá hạn kiểm 15 phút lâu nhất bao nhiêu giây; lớn hơn 0 là có dòng kẹt, cảnh báo ở §4). Dòng sang `FAILED` còn ghi log lỗi `outbox.event.failed` kèm `eventId`, `type`, `attempts`.

## 3. Tracing

OpenTelemetry trace cho HTTP, Prisma và lời gọi ra ngoài (VNPay, MoMo, GHN, email). Trace id gắn với `request_id` và được truyền qua job BullMQ để nối được đường đi request → outbox → consumer.

## 4. Cảnh báo

**Cho đội kỹ thuật:**

- Outbox `enqueued` quá 15 phút, hoặc backlog `pending` tăng liên tục.
- Inbox đã ngừng thử mà chưa áp dụng ([luồng dữ liệu §9.3](04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự)); IPN lỗi chữ ký tăng đột biến.
- Job định kỳ không chạy đúng lịch (đặc biệt job huỷ đơn và đối soát).
- GHN (Ticket 128, hiện là log lỗi khoá cố định, chưa có số liệu `/metrics`): `shipment_event_apply_gave_up` (sự kiện GHN ngừng thử áp dụng sau 10 lần hoặc 24 giờ), `shipment_reconciliation_gave_up` (Đối soát ngừng tra một Vận đơn sau 10 lần lỗi tạm thời liên tiếp), `shipment_reconciliation_access_denied` (GHN từ chối quyền hoặc thiếu cấu hình GHN, lượt Đối soát dừng). Job worker: `checkout.apply-shipment-events` mỗi phút, `checkout.reconcile-shipments` mỗi 15 phút ([modules/fulfillment.md §7](modules/fulfillment.md#7-job)).
- Hoàn tất đơn (Ticket 33, log lỗi khoá cố định): `order_completion_failed` (một đơn `DELIVERED` quá hạn Đổi trả không chuyển được T13; lượt sau thử lại).
- Phí ship dự phòng (Ticket 130, log cảnh báo khoá cố định, chưa có số liệu `/metrics`): `shipping_fee_fallback` kèm mã phường và lý do (GHN lỗi, từ chối, thiếu cấu hình, phường chưa ánh xạ). Log này dày lên là GHN hoặc ánh xạ có vấn đề.
- Tỷ lệ 5xx, P95 latency vượt ngưỡng ở §15; pool kết nối DB cạn.
- Readiness thất bại.

**Cho Staff (Cờ cần xử lý trên back-office, kèm thông báo):** `amount_mismatch` (BR-PAY-04), tiền về cho đơn không còn chờ thanh toán (BR-PAY-05), yêu cầu Hoàn tiền mới, tạo Vận đơn thất bại (T10), `shipment_exception` (BR-SHP-08), Vận đơn bị tạo cho đơn đã huỷ (business/05 mục 4.5), đơn Hoàn hàng chờ nhận về Kho.

## 5. Health check

| Endpoint            | Kiểm tra                    | Dùng cho                      |
| ------------------- | --------------------------- | ----------------------------- |
| `GET /health/live`  | Process còn chạy            | Restart container             |
| `GET /health/ready` | Kết nối được **PostgreSQL** | Load balancer nhận/bỏ replica |

Redis **không** nằm trong readiness: Redis lỗi chỉ làm suy giảm tính năng (ADR 0008, [04](04-data-flows.md#13-vai-trò-của-redisbullmq-và-khi-redis-lỗi) mục 13), được báo qua metric và cảnh báo. Worker có health riêng: còn kết nối PostgreSQL và job định kỳ chạy đúng lịch (chưa có: worker chưa mở cổng HTTP, Ticket 125).

> Triển khai (§6–13): chạy local trước; AWS là môi trường mục tiêu sau ([phạm vi sản phẩm](../business/01-vision-scope.md) mục 6).

## 6. Thành phần chạy

Cùng một image NestJS, chạy hai vai trò:

- **api**: HTTP stateless, nhiều replica.
- **worker**: outbox dispatcher, consumer BullMQ, job định kỳ ([04](04-data-flows.md)). Scale riêng với API. Entrypoint `dist/worker.js` (`npm run start:worker`; local `npm run start:worker:dev`); image chạy API mặc định, worker đổi lệnh thành `node dist/worker.js`. Nhiều worker chạy song song an toàn: dispatcher khoá dòng bằng `SKIP LOCKED`, job lặp lại chỉ có một lịch.

Lệnh chạy một lần, cùng image: `node dist/sync-ghn-wards.js` (`npm run ghn:sync-wards`) đồng bộ ánh xạ phường/xã sang GHN; chạy tay sau lần triển khai đầu và khi danh mục đổi ([fulfillment.md §10.2](modules/fulfillment.md#102-địa-chỉ-2-cấp-và-ánh-xạ-sang-ghn)). Phường chưa ánh xạ thì Tính thử dùng Phí ship dự phòng, nên chưa chạy lệnh này thì mọi đơn đều dùng phí dự phòng.

Phụ thuộc: PostgreSQL (nguồn dữ liệu duy nhất), Redis (queue, rate limit, cache), object storage tương thích S3 (ảnh Sản phẩm).

## 7. Môi trường phát triển (Docker Compose)

`docker-compose.yml` cho local và test tích hợp trong CI — không phải topology production:

| Service   | Vai trò                           |
| --------- | --------------------------------- |
| `api`     | NestJS chế độ watch               |
| `worker`  | Cùng code, chạy entrypoint worker |
| `redis`   | Redis                             |
| `minio`   | Object storage tương thích S3     |
| `mailpit` | Bắt email gửi ra để xem local     |

PostgreSQL không nằm trong Compose: local dùng PostgreSQL cài trên máy (`DATABASE_URL`, mặc định `localhost:5432`), app chạy trên máy bằng `npm run start:dev`. CI vẫn dùng service container PostgreSQL riêng trong `.github/workflows/ci.yml`.

Cổng thanh toán và GHN dùng **sandbox** ở local/staging; test tự động dùng adapter giả lập theo hợp đồng ([04-data-flows.md](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài)).

## 8. Môi trường

| Môi trường    | Mục đích                                                     | Dữ liệu                     | Tích hợp ngoài    |
| ------------- | ------------------------------------------------------------ | --------------------------- | ----------------- |
| `dev` (local) | Phát triển                                                   | Seed                        | Sandbox / giả lập |
| `staging`     | UAT, test tải k6 (§14–15), nghiệm thu sandbox VNPay/MoMo/GHN | Dữ liệu giả, không PII thật | Sandbox           |
| `production`  | Bán thật                                                     | Thật                        | Production        |

Cấu hình qua biến môi trường, kiểm tra fail-fast khi khởi động; secret lấy từ secret manager, không commit vào repo.

## 9. Topology production

```mermaid
flowchart TB
    Client["Storefront / Back-office"] --> CDN["CDN + WAF"]
    CDN --> LB["Load balancer"]
    LB --> API1["api #1"]
    LB --> API2["api #N"]
    API1 & API2 --> DB[("PostgreSQL managed")]
    API1 & API2 <--> Redis[("Redis managed")]
    Worker["worker"] --> DB
    Worker <--> Redis
    API1 & API2 --> S3["Object storage"]
    Worker --> Ext["VNPay / MoMo / GHN / Email"]
    Ext -. IPN / webhook .-> LB
```

- Ít nhất 2 replica API; replica không giữ state (phiên, giỏ đều ở DB/Redis).
- PostgreSQL managed có backup tự động và point-in-time recovery.
- Graceful shutdown: ngừng nhận request mới, hoàn tất request/job đang chạy, rồi thoát.

## 10. CI/CD

Mỗi Pull Request: lint, typecheck, unit test, e2e test với PostgreSQL + Redis thật (service container), `prisma migrate deploy` + seed trên DB rỗng. Merge vào `main`: build image một lần, deploy staging, chạy smoke test, promote cùng image lên production sau khi duyệt.

Migration chạy như **một job riêng trước khi** rollout replica mới, không chạy lúc khởi động app.

## 11. Thay đổi schema khi đang chạy nhiều replica

Dùng **expand → migrate → contract**:

1. Thêm schema tương thích ngược (cột nullable, bảng mới).
2. Deploy code đọc/ghi được cả hai dạng.
3. Backfill và kiểm tra.
4. Khi mọi replica đã ở bản mới, xoá dạng cũ ở một release sau.

Không đổi tên/xoá cột trong cùng release với code dùng tên mới.

## 12. Gate trước khi bật thanh toán thật

- Test tích hợp với PostgreSQL/Redis thật; test đồng thời cho bán vượt và đặt đơn trùng.
- Test hợp đồng với VNPay và MoMo; nghiệm thu sandbox các kịch bản IPN timeout, trùng, sai thứ tự, sai số tiền (BR-PAY-03, BR-PAY-04), tiền về cho đơn đã huỷ (BR-PAY-05).
- Replay outbox/worker, Giữ hàng hết hạn, rolling migration, graceful shutdown.
- Hợp đồng merchant và UAT của cả hai Cổng ([ADR 0004](../adr/0004-payment-gateways-vnpay-momo-cod.md)).

## 13. Điều kiện go-live

Ngoài các gate kỹ thuật ở §12, phải hoàn tất danh sách pháp lý ở [06-compliance.md](../business/06-compliance.md) mục 6 (dữ liệu cá nhân, hoá đơn điện tử, thông báo website, thời hạn lưu dữ liệu).

> NFR (§14–20) **Nháp**. Mọi con số đánh dấu Giả định là **[Giả định · kiểm chứng: k6 trên staging]** — mục tiêu thiết kế, không phải cam kết SLA.

## 14. Quy mô

| Chỉ số              | Giả định MVP                                   | Nguồn                                                      |
| ------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| Đơn hàng/ngày       | 500–5.000                                      | [01-vision-scope.md](../business/01-vision-scope.md) mục 6 |
| Đơn giờ cao điểm    | ~20% đơn/ngày trong 1 giờ → tới ~1.000 đơn/giờ | [Giả định · kiểm chứng: k6 trên staging]                   |
| Tỷ lệ xem/đặt       | ~50 request đọc cho mỗi đơn                    | [Giả định · kiểm chứng: k6 trên staging]                   |
| Đỉnh khuyến mãi     | ×5 lưu lượng bình thường trong 15 phút         | [Giả định · kiểm chứng: k6 trên staging]                   |
| Sản phẩm / Biến thể | ~5.000 / ~50.000                               | [Giả định · kiểm chứng: k6 trên staging]                   |

## 15. Hiệu năng

| Thao tác                                 | P95 mục tiêu                                                   |
| ---------------------------------------- | -------------------------------------------------------------- |
| Danh sách / tìm kiếm / chi tiết Sản phẩm | < 300 ms                                                       |
| Giỏ hàng                                 | < 200 ms                                                       |
| Tính thử                                 | < 800 ms (gồm gọi phí ship GHN; quá hạn thì dùng phí dự phòng) |
| Đặt đơn                                  | < 1 s                                                          |
| Xử lý IPN (lưu inbox, trả `2xx`)         | < 200 ms                                                       |

**Kiểm chứng:** kịch bản k6 trên staging — duyệt Sản phẩm, thêm giỏ, Tính thử, đặt đơn đồng thời trên cùng Biến thể ít hàng. Điều kiện đạt: P95 trong ngưỡng, **không bán vượt** (BR-INV-02), không tạo đơn trùng, không lỗi 5xx do hết kết nối DB.

## 16. Độ sẵn sàng và phục hồi

| Mục                       | [Giả định · kiểm chứng: k6 trên staging]                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Availability API          | 99,5%/tháng                                                                                                                                |
| RPO                       | ≤ 5 phút (point-in-time recovery của PostgreSQL)                                                                                           |
| RTO                       | ≤ 1 giờ                                                                                                                                    |
| Redis lỗi                 | Không làm API `unready`, không mất dữ liệu nghiệp vụ ([ADR 0008](../adr/0008-redis-outage-degrades-not-unready.md))                        |
| Cổng thanh toán / GHN lỗi | Đơn không bị mất: Đối soát bù lại; tính phí ship dùng phí dự phòng ([04-data-flows.md](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài)) |

## 17. Tính đúng đắn (ưu tiên hơn hiệu năng)

- Không bán vượt tồn kho; mọi thay đổi Tồn kho/Giữ hàng trong transaction có khoá dòng.
- Thông báo thanh toán lặp chỉ xử lý một lần (BR-PAY-03); đặt đơn có idempotency key.
- Tổng hoàn không vượt số thực nhận (BR-REF-06).

## 18. Ngân sách kết nối PostgreSQL

`tổng kết nối = (số replica API × pool API) + (số worker × pool worker) + dự phòng migration/admin` phải nhỏ hơn `max_connections` của DB, chừa ≥ 20%.

Ví dụ khởi điểm: 2 API × 10 + 1 worker × 5 + 5 = 30 kết nối, phù hợp instance nhỏ (`max_connections` ~100). Khi scale thêm replica mà vượt ngân sách, thêm connection pooler (PgBouncer/RDS Proxy) trước khi tăng instance DB. Transaction giữ khoá phải ngắn và không gọi ra ngoài (GHN, Cổng thanh toán) bên trong transaction.

## 19. Rà soát ảnh Sản phẩm trước khi bật luật 3 ảnh

BR-CAT-29 chỉ kiểm khi Sản phẩm sang `active`, nên Sản phẩm `active`/`archived` cũ có dưới 3 ảnh vẫn giữ nguyên trạng thái. Script chỉ đọc liệt kê chúng để vận hành bổ sung ảnh:

```bash
npm run audit:product-images   # đọc DATABASE_URL từ môi trường hoặc .env
```

Thoát `0` = sạch; `1` = có Sản phẩm thiếu ảnh (in id, slug, trạng thái, số ảnh); `2` = không chạy được. Chạy trên DB thật trước khi deploy là việc của chủ dự án.

## 20. Lưu trữ dữ liệu

Thời hạn lưu log, EmailLog, outbox và các dữ liệu còn chờ pháp chế chốt: xem [06-compliance.md](../business/06-compliance.md) mục 5. Job dọn dẹp: [04-data-flows.md](04-data-flows.md#12-job-định-kỳ) mục 12.

## 21. Bảo mật và tuân thủ

Xem [05-auth-security.md](05-auth-security.md) và [06-compliance.md](../business/06-compliance.md).
