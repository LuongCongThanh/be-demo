# Module `fulfillment`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §6, [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md) T10–T12, T14, §4.5, §4.7. Tích hợp GHN: [§10](#10-tích-hợp-ghn). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: danh mục đơn vị hành chính 2 cấp, Vận đơn, sự kiện vận chuyển thô, ánh xạ phường/xã sang GHN (§10.2).
- Tính phí ship (GHN thời gian thực, Phí ship dự phòng, miễn phí ship theo ngưỡng — BR-SHP-01..04).
- Tạo Vận đơn khi Staff bàn giao, nhận webhook và Đối soát trạng thái giao, phát hiện sự cố.
- Không sở hữu: trạng thái Đơn và Cờ. `fulfillment` không gọi module nghiệp vụ nào ([module-architecture-conventions.md §7](../../conventions/module-architecture-conventions.md)): `checkout` điều phối, gọi các hàm ở §3 rồi tự chuyển T10–T12 và gắn Cờ.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.9](../11-database.md#49-fulfillment).

- `provinces`, `wards` — đơn vị hành chính 2 cấp
  - Đã có từ [Ticket 127](../../../supporting/plan/tasks/done/127-administrative-units-api.md): dữ liệu ở `prisma/administrative-units/`, nạp bằng migration.
- `shipments` — Vận đơn GHN, một mỗi đơn. Đã có từ Ticket 32; lịch backoff Đối soát (`poll_attempts`, `next_poll_at`) từ Ticket 128.
- `shipment_events` — inbox thô sự kiện GHN. Đã có từ Ticket 128.
- `ghn_ward_mappings` — ID và tên phường, tỉnh 2 cấp của GHN cho mỗi phường/xã. Đã có từ Ticket 129; tính phí ship cũng dùng ID này (§10.2).

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                 | Gọi bởi                                                  | Ghi chú                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quoteShippingFee({ wardCode, address, weightGrams, fallbackFee })` | `checkout` (Tính thử, đặt đơn; ngoài giao dịch)          | Đã có (Ticket 130). Trả `{ fee, isFallback }`. Không có phí của GHN (§10.1) → `fallbackFee` với `isFallback`, để `checkout` gắn Cờ `shipping_fee_fallback` (BR-SHP-02). `fallbackFee` do `checkout` đọc từ cấu hình vận hành ([ADR 0036](../../adr/0036-checkout-reads-settings-through-port.md)); ngưỡng miễn phí ship cũng do `checkout` xét trước khi gọi |
| `requestHandover({ orderId, codAmount, actorUserId })`              | `checkout` (Staff bàn giao, trong giao dịch đã khoá đơn) | Đã có. Tạo `shipments` `creating`, hoặc đưa dòng `creation_failed` về `creating` (dùng lại dòng); ghi outbox `fulfillment.handover-requested`. Vận đơn ở trạng thái khác → 409 `shipment_in_progress`                                                                                                                                                        |
| `hasPendingCreation(orderId)`                                       | `checkout` (guard T9)                                    | Đã có. `true` khi `creating`/`creation_unknown` (business/05 §4.5)                                                                                                                                                                                                                                                                                           |
| `createShipment(order)`                                             | `checkout` (consumer trong worker, ngoài giao dịch)      | Đã có. Gọi GHN, idempotent theo Mã đơn. `created` (cả khi lần trước đã tạo; ghi `created` và outbox `fulfillment.shipment-created`), `failed` (GHN từ chối hẳn; Vận đơn vẫn chờ; `wardUnmapped` khi phường chưa ánh xạ và lỗi có thể do địa chỉ, §10.2), `skipped` (không còn chờ tạo). Lỗi tạm thời → `creation_unknown` và ném lỗi                         |
| `recordCreationFailure(orderId, error)`                             | `checkout` (cùng giao dịch với Cờ)                       | Đã có. `creation_failed` + `last_error`; `false` khi Vận đơn không còn chờ tạo, nên chạy lại không ghi hai Cờ                                                                                                                                                                                                                                                |
| `hasShipmentInProgress(orderId)`                                    | `ordering` (sửa thông tin giao hàng, BR-ORD-10)          | Chưa có. `true` khi đơn có Vận đơn `creating`, `creation_unknown` hoặc đã tạo xong và chưa huỷ: từ lúc đó thông tin giao hàng chỉ sửa được ở phía GHN                                                                                                                                                                                                        |
| `assertDeliveryArea({ provinceCode, wardCode })`                    | `ordering` (Tính thử), `user-profile` (sổ địa chỉ)       | Đã có. Tỉnh không có hoặc không hoạt động → 400 `invalid_province`; phường không có, không hoạt động hoặc không thuộc tỉnh → 400 `invalid_ward` (BR-ORD-04)                                                                                                                                                                                                  |
| `cancelShipment(orderId)`                                           | `checkout` (Vận đơn tạo xong cho đơn đã huỷ; T14 sau)    | Đã có. Gọi GHN huỷ ngoài giao dịch: `CANCELLED`, hoặc giữ trạng thái và ghi `last_error` khi GHN không cho huỷ (đã lấy hàng)                                                                                                                                                                                                                                 |
| `listWardMappings(unmappedOnly)`, `getWardMapping(wardCode)`        | `checkout` (route Admin)                                 | Đã có (Ticket 129). Phường/xã đang hoạt động kèm ánh xạ GHN (`null` khi chưa có)                                                                                                                                                                                                                                                                             |
| `findGhnWardTarget(wardCode, { ghnProvinceId, ghnWardId })`         | `checkout` (route Admin, ngoài giao dịch)                | Đã có (Ticket 129). Kiểm ID với danh mục GHN, trả tên nguyên văn; phường lạ → 404, GHN không có ID đó → 400 `invalid_ghn_ward`, GHN không trả lời, từ chối hoặc thiếu cấu hình → 503                                                                                                                                                                         |
| `confirmWardMapping(wardCode, target, adminId)`                     | `checkout` (cùng giao dịch với audit)                    | Đã có (Ticket 129). Lưu ánh xạ kèm `verified_by`, trả ánh xạ bị thay                                                                                                                                                                                                                                                                                         |
| `findDueShipmentEvents(limit)`                                      | `checkout` (job áp dụng sự kiện, worker)                 | Đã có (Ticket 128). Sự kiện chờ đổi đơn (`applied_at IS NULL`, `next_attempt_at <= now`) theo thứ tự thời điểm GHN, kèm `orderId` và kết quả (đã giao, hoàn, sự cố, GHN huỷ)                                                                                                                                                                                 |
| `settleShipmentEvent(eventId)`                                      | `checkout` (cùng giao dịch đổi đơn)                      | Đã có (Ticket 128). Đặt `applied_at`; `false` khi lần chạy khác đã áp dụng                                                                                                                                                                                                                                                                                   |
| `retryShipmentEventLater(event)`                                    | `checkout` (sự kiện tới sớm hoặc lỗi)                    | Đã có (Ticket 128). Tăng `attempts`, đặt `next_attempt_at` (1, 2, 5, 10, 30 phút rồi mỗi giờ); `null` khi đã 10 lần hoặc 24 giờ kể từ lúc nhận                                                                                                                                                                                                               |
| `pollShipments(limit, deadline)`                                    | `checkout` (job Đối soát, ngoài giao dịch)               | Đã có (Ticket 128). Tra GHN các Vận đơn tới lượt (§10.1), lưu trạng thái thành sự kiện `reconciliation`; trả Vận đơn `creation_unknown` cần tra theo Mã đơn và `accessDenied` khi GHN từ chối quyền                                                                                                                                                          |
| `resolveUnknownCreation(shipment, orderNumber)`                     | `checkout` (job Đối soát, ngoài giao dịch)               | Đã có (Ticket 128). Tra GHN theo Mã đơn: có → `created` (Vận đơn `created` + outbox `fulfillment.shipment-created`); không có và Vận đơn 24 giờ không đổi → `given_up`; còn lại `waiting`, `retry_later` hoặc `access_denied`                                                                                                                                |

## 4. API

| Method | Path                                                  | Actor  | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ----------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/provinces`, `/provinces/:code/wards`                | public | Đã có. Chọn địa chỉ ở checkout / sổ địa chỉ: `[{ code, name }]` chỉ đơn vị đang hoạt động, tên đầy đủ ("Phường Sài Gòn"), xếp theo tiếng Việt; tỉnh không có hoặc không hoạt động → 404. `Cache-Control: public, max-age=3600, s-maxage=86400` (404 không có header này). 120 request/phút                                                                                                                                                                                                                                                                                                      |
| `POST` | `/webhooks/ghn`                                       | GHN    | Đã có (Ticket 128, `fulfillment/api/controllers/ghn-webhook.controller.ts`). Header `x-ghn-webhook-secret` phải bằng `GHN_WEBHOOK_SECRET` (so sánh constant-time trên SHA-256; thiếu biến → mọi callback 401). Body không qua DTO (GHN gửi thêm trường): `OrderCode`, `Status` là chuỗi khác rỗng, `Time` là ngày hợp lệ, sai → 400 `GHN callback needs OrderCode, Status and a valid Time`. Lưu `shipment_events` rồi trả `200 { received: true }`, kể cả sự kiện lặp và `OrderCode` không khớp Vận đơn nào (chỉ log cảnh báo, không lưu). Không chịu giới hạn request chung (`@SkipThrottle`) |
| `GET`  | `/admin/shipments?orderId=`                           | staff  | Trạng thái, lỗi cuối                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET`  | `/admin/ghn-ward-mappings?unmapped=true&page=&limit=` | admin  | Đã có (Ticket 129, `checkout/admin/controllers/admin-ghn-ward-mappings.controller.ts`). Phường/xã đang hoạt động kèm ánh xạ và `flaggedOrderCount` (số đơn có Cờ `shipment_creation_failed` chưa gỡ, `details.reason = ghn_ward_unmapped`; `checkout` đếm), nhiều đơn nhất trước; bỏ `unmapped` thì trả mọi phường. Quyền `ADMINISTRATION_GHN_WARD_MAPPING_VIEW` (US-1004 AC1)                                                                                                                                                                                                                  |
| `PUT`  | `/admin/ghn-ward-mappings/:wardCode`                  | admin  | Đã có (Ticket 129). Body `{ ghnProvinceId, ghnWardId }`; tên lấy từ danh mục GHN; ghi `verified_by` và audit `ghn-ward-mapping.confirm`. Lỗi: 400 (`invalid_ghn_ward`), 404, 503. Quyền `ADMINISTRATION_GHN_WARD_MAPPING_MANAGE` (US-1004 AC2)                                                                                                                                                                                                                                                                                                                                                  |

## 5. Luồng

### 5.1. Bàn giao và tạo Vận đơn

```mermaid
sequenceDiagram
    actor S as Staff
    participant C as checkout
    participant F as fulfillment
    participant W as worker (checkout)
    participant G as GHN

    S->>C: POST /admin/orders/:id/hand-over (202, đơn vẫn PACKING)
    C->>F: requestHandover → shipments creating + outbox (cùng giao dịch, đơn đã khoá)
    W->>F: consume fulfillment.handover-requested → createShipment(order)
    F->>G: create order (client_order_code = Mã đơn, COD = Tổng tiền hoặc 0)
    alt thành công
        F->>F: created + ghn_order_code + outbox fulfillment.shipment-created
        W->>C: T10 SYSTEM + xoá Hàng chờ xuất (một giao dịch)
    else GHN từ chối (4xx trừ 408/429)
        W->>F: recordCreationFailure + Cờ shipment_creation_failed (một giao dịch); đơn giữ PACKING
    else timeout / 5xx / 408 / 429 / mạng
        F->>F: creation_unknown; outbox thử lại; Đối soát (§10.1) hỏi GHN theo Mã đơn
    end
```

Idempotency với GHN theo `client_order_code` = Mã đơn, nên gửi lại hay bàn giao lại không tạo Vận đơn thứ hai (BR-SHP-05). Bàn giao lại chỉ được khi Vận đơn `creation_failed`; Cờ cũ giữ để Staff gỡ (Ticket 33). Nếu GHN tạo xong khi đơn đã `CANCELLED`, `checkout` gắn Cờ `shipment_exception` (`details.reason = created_for_cancelled_order`) rồi gọi `cancelShipment` (business/05 §4.5).

### 5.2. Cập nhật trạng thái giao

Webhook (`source = webhook`) và Đối soát (`source = reconciliation`) cùng ghi vào `shipment_events` — UK `(shipment_id, dedup_key)`, `dedup_key` = `<ghn_status>@<thời điểm GHN ISO>`, nên sự kiện trùng (kể cả webhook và Đối soát đọc cùng một thay đổi) chỉ lưu một lần — rồi đi chung một đường xử lý. `raw_payload` chỉ giữ `OrderCode`, `ClientOrderCode`, `Type`, `Status`, `Time`, `Reason`, `ReasonCode` (bỏ tên, SĐT tài xế). Ánh xạ 23 mã `ghn_status` (`fulfillment/models/shipment-event.model.ts`):

- `delivered` → T11.
- `return`, `return_transporting`, `return_sorting`, `returning`, `return_fail`, `returned` → T12 (một lần).
- Sự cố (BR-SHP-08): `exception`, `lost`, `damage`, `scrap`, và `cancel` khi hệ thống không yêu cầu huỷ → Cờ `shipment_exception` (`details = { ghnStatus }`, một Cờ mở mỗi đơn), đơn giữ `SHIPPING` để Staff chọn T14 (Ticket 33). `cancel` khi Vận đơn đã `cancelled` (hệ thống đã gọi `cancelShipment`) không đổi đơn.
- Mã còn lại (`ready_to_pick`, `picked`, `delivering`, `delivery_fail`, `waiting_to_return`…) chỉ cập nhật trạng thái Vận đơn; mã lạ chỉ ghi log.

Trạng thái Vận đơn và `shipments.last_event_at` chỉ cập nhật khi sự kiện mới hơn `last_event_at`. Sự kiện chỉ đổi Vận đơn được đặt `applied_at` ngay khi lưu; sự kiện cần đổi đơn chờ job `checkout.apply-shipment-events` (§7) áp dụng theo từng đơn, theo thứ tự thời điểm GHN, mỗi sự kiện một giao dịch có khoá `FOR UPDATE` trên đơn. Áp dụng xong hoặc bỏ qua (đã qua bước) → đặt `applied_at`; tới sớm (đơn chưa `SHIPPING`, T10 chưa xong) hoặc lỗi (ví dụ thiếu Khoản thu COD: giao dịch rollback) → giữ `applied_at` null, tăng `attempts`, đặt `next_attempt_at` (1, 2, 5, 10, 30 phút rồi mỗi giờ), ngừng sau 10 lần hoặc 24 giờ với log lỗi `shipment_event_apply_gave_up`; mâu thuẫn với trạng thái cuối (ví dụ hoàn sau khi `DELIVERED`) → đặt `applied_at`, chỉ ghi log cảnh báo ([`../04-data-flows.md`](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) §9.3).

## 6. Sự kiện

Phát: `fulfillment.handover-requested` (consumer: `checkout` tạo Vận đơn và chuyển T10), `fulfillment.shipment-created` (chưa có consumer; Ticket 35 gửi thông báo). Payload chỉ `{ orderId }`. Chưa phát `fulfillment.shipment-delivered`, `fulfillment.returned-to-sender`, `fulfillment.shipment-exception`: outbox processor báo lỗi với sự kiện chưa có consumer, nên Ticket 35 thêm việc phát cùng consumer email. Ticket 128 đổi đơn trực tiếp trong worker `checkout` (§5.2).

Lắng nghe: `ordering.order-cancelled` — huỷ Vận đơn nếu đã tạo.

## 7. Job

| Job                                                                                        | Tần suất                                                                             |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Đối soát trạng thái Vận đơn (`creation_unknown` và Vận đơn chưa ở trạng thái cuối) với GHN | Mỗi 15 phút **[Lựa chọn vận hành MVP; không phải cam kết quota API hay SLA độ mới]** |
| Thử lại `shipment_events` chưa áp dụng (`applied_at IS NULL AND next_attempt_at <= now`)   | Mỗi phút                                                                             |

Đã có (Ticket 128): `checkout.reconcile-shipments` (`checkout/services/shipment-reconciliation.service.ts`, gọi `fulfillment/services/shipment-polling.service.ts`) và `checkout.apply-shipment-events` (`checkout/services/shipment-event-application.service.ts`). Hai job chạy trong worker trên hàng đợi BullMQ của outbox: module đăng ký qua port `RecurringJobs` (`src/infrastructure/queue/recurring-job.port.ts`), `OutboxWorker` lên lịch, vì mỗi hàng đợi chỉ có một `process`. Cảnh báo là log lỗi khoá cố định, chưa có số liệu `/metrics` (`MetricsModule` chỉ ở API).

## 8. Bao phủ nghiệp vụ

BR-SHP-01..08, BR-ORD-04, US-303, US-603, US-609 (phát hiện), US-1004; business/05 T10–T12, T14, §4.2, §4.5, §4.7.

## 9. Câu hỏi mở

- GHN sandbox có nhận tên phường/tỉnh của danh mục 127 không (GHN cần tên đúng danh mục của GHN; phường đã ánh xạ thì gửi tên GHN, §10.2); gói từ 20 kg cần kích thước `items[]`.
- Phí thật của GHN sandbox chưa được đối chiếu (chưa có token); số đo hộp đóng gói cho `GHN_PACKAGE_SIZE_CM` do chủ shop chốt trước go-live (BR-SHP-01).
- Thời hạn lưu `raw_payload` — chờ pháp chế/kế toán ([`../../business/06-compliance.md`](../../business/06-compliance.md) §5).

## 10. Tích hợp GHN

### 10.1. Các API dùng

| Việc                | Khi nào                     | Quy tắc                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tính phí ship       | Tính thử và đặt đơn         | Đã có (Ticket 130). `POST /shiip/public-api/v2/shipping-order/fee` với `to_ward_id_v2` (§10.2), tổng cân nặng, kích thước gói `GHN_PACKAGE_SIZE_CM`, `service_type_id` như khi tạo Vận đơn; phí là `data.total` (BR-SHP-01). Chờ tối đa `GHN_FEE_TIMEOUT`. GHN lỗi, từ chối, quá hạn, thiếu cấu hình hoặc phường chưa ánh xạ → **Phí ship dự phòng**, log cảnh báo `shipping_fee_fallback` kèm lý do, đơn có Cờ (BR-SHP-02). Tạm tính sau Voucher đạt Ngưỡng miễn phí ship → 0đ, không hỏi GHN, không Cờ (BR-SHP-03/04)                                                                                                                                                                                |
| Tạo Vận đơn         | Staff bàn giao              | Chạy nền qua outbox. `POST /shiip/public-api/v2/shipping-order/create`, header `Token`, `ShopId`; `is_new_to_address` + tên phường/tỉnh (của GHN khi đã ánh xạ, §10.2); `weight` = tổng cân nặng; `service_type_id` 2 (< 20 kg) hoặc 5 (≥ 20 kg); `payment_type_id` 1 (shop trả phí); `required_note` theo cấu hình. HTTP 4xx trừ 408/429 → thất bại: giữ `PACKING` + Cờ. Timeout, 5xx, 408, 429, lỗi mạng → `creation_unknown`, outbox thử lại và Đối soát chốt (không coi là thất bại, business/05 §4.5). Thành công → `SHIPPING` (T10). Bàn giao lại **dùng lại** Vận đơn đó — idempotency theo Mã đơn (BR-SHP-05). COD: thu hộ = Tổng tiền với đơn COD, 0 với đơn đã thanh toán online (BR-SHP-07) |
| Webhook trạng thái  | GHN đẩy                     | Đã có (Ticket 128). Đường cập nhật trạng thái chính: xác minh nguồn (secret header `GHN_WEBHOOK_SECRET`), lưu sự kiện thô, ánh xạ sang T11/T12 hoặc Cờ sự cố (BR-SHP-06, BR-SHP-08) (§4, §5.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Đối soát trạng thái | Polling GHN mỗi **15 phút** | Đã có (Ticket 128). Cơ chế dự phòng để bù webhook bị mất; không thay thế webhook. Đây là chu kỳ vận hành cố định của MVP, không phải cam kết quota API hay SLA độ mới vì tài liệu công khai của GHN không xác nhận các giới hạn đó.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Polling chỉ đối soát các Vận đơn cần kiểm tra; ghi vào cùng inbox với webhook (§5.2). Cài đặt (Ticket 128):

- Vận đơn `created`, `picked`, `delivering`, `returning`: `GET /shiip/public-api/v2/shipping-order/detail?order_code=…`, lưu `status` + `updated_date` thành sự kiện `reconciliation` (cùng `dedup_key` với webhook).
- Vận đơn `creation_unknown`: `GET /shiip/public-api/v2/shipping-order/detail-by-client-code?client_order_code=<Mã đơn>`. Có → Vận đơn `created` + outbox `fulfillment.shipment-created`, rồi T10 như §5.1. Không có và Vận đơn 24 giờ không đổi (sau lần outbox thử cuối) → `creation_failed` + Cờ `shipment_creation_failed` (`details.error = "GHN has no order for it 24 hours after the last attempt"`), đơn giữ `PACKING`. Chưa tới 24 giờ → chờ lượt sau. GHN trả 400 = không có đơn.
- Lỗi tạm thời (timeout, 5xx, 408, 429, body lạ): giữ nguyên trạng thái, backoff theo từng Vận đơn bằng `shipments.poll_attempts`, `next_poll_at`: 15, 30, 60, 120 phút rồi mỗi 240 phút; 10 lần lỗi liên tiếp → ngừng tra Vận đơn đó, log lỗi `shipment_reconciliation_gave_up`. GHN trả lời được thì xoá lịch backoff.
- GHN trả 400 (không có đơn) cho một mã GHN đã biết: ngừng tra Vận đơn đó (`poll_attempts` = 10), log lỗi `shipment_reconciliation_gave_up`; webhook vẫn cập nhật.
- GHN từ chối quyền (4xx khác 400, 408, 429, ví dụ 401, 403) hoặc thiếu cấu hình GHN: log lỗi `shipment_reconciliation_access_denied`, dừng lượt chạy.
- Mỗi lượt chỉ bắt đầu tra GHN trong 60 giây đầu: job chạy trên hàng đợi outbox, một job một lúc, nên lượt dài (GHN chậm tới timeout) giữ chân job bàn giao. Vận đơn chưa tới lượt chờ lần chạy sau.

Xử lý sự kiện sai thứ tự theo [luồng dữ liệu §9.3, §12](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự).

### 10.2. Địa chỉ 2 cấp và ánh xạ sang GHN

- Địa chỉ giao hàng theo **2 cấp: tỉnh/thành phố và phường/xã**, theo sắp xếp đơn vị hành chính từ 07/2025, kèm địa chỉ chi tiết (BR-ORD-04). Hệ thống lưu danh mục đơn vị hành chính của riêng mình.
- Bảng `ghn_ward_mappings` (Ticket 129) nối phường/xã với ID và tên 2 cấp của GHN (không có quận). Tạo Vận đơn gửi `is_new_to_address: true` với tên GHN nguyên văn khi phường đã ánh xạ, chưa ánh xạ thì gửi tên của danh mục; thiếu ánh xạ không chặn bàn giao. API tính phí nhận `to_ward_id_v2` là ID của bảng này; phường chưa ánh xạ thì không hỏi GHN mà dùng Phí ship dự phòng.
- **Đồng bộ:** `npm run ghn:sync-wards` (`src/sync-ghn-wards.ts`, sau `npm run build`; cần `GHN_TOKEN`, `GHN_SHOP_ID`) đọc `GET /shiip/public-api/v3/master-data/province/all` và `…/v3/master-data/ward/all-by-province-id?province_id=` (trang 200 dòng, chỉ `status` 1), khớp theo tên hoặc `extension_names`, bỏ qua hoa thường và vị trí dấu thanh. Khớp đúng một đơn vị mới ghi; dòng Admin đã xác nhận giữ nguyên, dòng tự động theo GHN khi GHN đổi, không xoá dòng nào. Lệnh in phường chưa khớp kèm ID, tên các phường GHN chưa dùng của tỉnh đó để Admin ánh xạ tay. Chạy tay sau khi triển khai và khi danh mục đổi; lỗi thì thoát mã 1, chạy lại được.
- **Cờ do thiếu ánh xạ:** GHN không có mã lỗi riêng cho tên phường sai. Khi phường chưa ánh xạ và GHN trả 400 không phải `PHONE_INVALID`, `CLIENT_NOT_OWNER_OF_SHOP`, `SERVICE_NOT_FOUND_CONFIG_FEE`, Cờ `shipment_creation_failed` có thêm `details.reason = ghn_ward_unmapped`. Đây là nguyên nhân có thể, `details.error` giữ lời GHN. Admin ánh xạ xong, Quản lý shop bàn giao lại rồi gỡ Cờ (US-1004 AC2).
