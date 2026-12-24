# Module `fulfillment`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §6, [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md) T10–T12, T14, §4.5, §4.7. Tích hợp GHN: [§10](#10-tích-hợp-ghn). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: danh mục đơn vị hành chính 2 cấp, Vận đơn, sự kiện vận chuyển thô (và ánh xạ phường/xã sang GHN nếu cần, §10.2).
- Tính phí ship (GHN thời gian thực, Phí ship dự phòng, miễn phí ship theo ngưỡng — BR-SHP-01..04).
- Tạo Vận đơn khi Staff bàn giao, nhận webhook và Đối soát trạng thái giao, phát hiện sự cố.
- Không sở hữu: trạng thái Đơn và Cờ. `fulfillment` không gọi module nghiệp vụ nào ([module-architecture-conventions.md §7](../../conventions/module-architecture-conventions.md)): `checkout` điều phối, gọi các hàm ở §3 rồi tự chuyển T10–T12 và gắn Cờ.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.9](../11-database.md#49-fulfillment).

- `provinces`, `wards` — đơn vị hành chính 2 cấp
  - Đã có từ [Ticket 127](../../../supporting/plan/tasks/done/127-administrative-units-api.md): dữ liệu ở `prisma/administrative-units/`, nạp bằng migration.
- `shipments` — Vận đơn GHN, một mỗi đơn. Đã có từ Ticket 32.
- `shipment_events` — inbox thô sự kiện GHN. Chưa có (Ticket 128).
- `ghn_ward_mappings` — ID và tên phường, tỉnh của GHN. Chưa có: Ticket 129, cần trước phí ship GHN (Ticket 130) (§10.2).

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                            | Gọi bởi                                                  | Ghi chú                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quoteShippingFee(address, weightGrams, subtotalAfterVoucher)` | `ordering` (Tính thử, đặt đơn)                           | Trả `{ fee, isFallback }`; GHN lỗi/timeout hoặc phường chưa ánh xạ → Phí ship dự phòng (mặc định 30.000đ), `isFallback` để `ordering` gắn Cờ `shipping_fee_fallback` (BR-SHP-02)                                                                              |
| `requestHandover({ orderId, codAmount, actorUserId })`         | `checkout` (Staff bàn giao, trong giao dịch đã khoá đơn) | Đã có. Tạo `shipments` `creating`, hoặc đưa dòng `creation_failed` về `creating` (dùng lại dòng); ghi outbox `fulfillment.handover-requested`. Vận đơn ở trạng thái khác → 409 `shipment_in_progress`                                                         |
| `hasPendingCreation(orderId)`                                  | `checkout` (guard T9)                                    | Đã có. `true` khi `creating`/`creation_unknown` (business/05 §4.5)                                                                                                                                                                                            |
| `createShipment(order)`                                        | `checkout` (consumer trong worker, ngoài giao dịch)      | Đã có. Gọi GHN, idempotent theo Mã đơn. `created` (cả khi lần trước đã tạo; ghi `created` và outbox `fulfillment.shipment-created`), `failed` (GHN từ chối hẳn; Vận đơn vẫn chờ), `skipped` (không còn chờ tạo). Lỗi tạm thời → `creation_unknown` và ném lỗi |
| `recordCreationFailure(orderId, error)`                        | `checkout` (cùng giao dịch với Cờ)                       | Đã có. `creation_failed` + `last_error`; `false` khi Vận đơn không còn chờ tạo, nên chạy lại không ghi hai Cờ                                                                                                                                                 |
| `hasShipmentInProgress(orderId)`                               | `ordering` (sửa thông tin giao hàng, BR-ORD-10)          | Chưa có. `true` khi đơn có Vận đơn `creating`, `creation_unknown` hoặc đã tạo xong và chưa huỷ: từ lúc đó thông tin giao hàng chỉ sửa được ở phía GHN                                                                                                         |
| `assertDeliveryArea({ provinceCode, wardCode })`               | `ordering` (Tính thử), `user-profile` (sổ địa chỉ)       | Đã có. Tỉnh không có hoặc không hoạt động → 400 `invalid_province`; phường không có, không hoạt động hoặc không thuộc tỉnh → 400 `invalid_ward` (BR-ORD-04)                                                                                                   |
| `cancelShipment(orderId)`                                      | `checkout` (Vận đơn tạo xong cho đơn đã huỷ; T14 sau)    | Đã có. Gọi GHN huỷ ngoài giao dịch: `CANCELLED`, hoặc giữ trạng thái và ghi `last_error` khi GHN không cho huỷ (đã lấy hàng)                                                                                                                                  |

## 4. API

| Method | Path                                     | Actor  | Ghi chú                                                                                                                                                                                                                                                                                    |
| ------ | ---------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/provinces`, `/provinces/:code/wards`   | public | Đã có. Chọn địa chỉ ở checkout / sổ địa chỉ: `[{ code, name }]` chỉ đơn vị đang hoạt động, tên đầy đủ ("Phường Sài Gòn"), xếp theo tiếng Việt; tỉnh không có hoặc không hoạt động → 404. `Cache-Control: public, max-age=3600, s-maxage=86400` (404 không có header này). 120 request/phút |
| `POST` | `/webhooks/ghn`                          | GHN    | Ticket 128. Xác minh secret header, lưu `shipment_events`, trả `200`                                                                                                                                                                                                                       |
| `GET`  | `/admin/shipments?orderId=`              | staff  | Trạng thái, lỗi cuối                                                                                                                                                                                                                                                                       |
| `GET`  | `/admin/ghn-ward-mappings?unmapped=true` | admin  | Ticket 129. Phường chưa ánh xạ + số đơn có Cờ `shipment_creation_failed` do phường chưa ánh xạ (`checkout` đếm Cờ) (US-1004 AC1)                                                                                                                                                           |
| `PUT`  | `/admin/ghn-ward-mappings/:wardCode`     | admin  | Ticket 129. Lưu ánh xạ, ghi `verified_by` (US-1004 AC2)                                                                                                                                                                                                                                    |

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
        F->>F: creation_unknown; outbox thử lại; Đối soát (Ticket 128) hỏi GHN theo Mã đơn
    end
```

Idempotency với GHN theo `client_order_code` = Mã đơn, nên gửi lại hay bàn giao lại không tạo Vận đơn thứ hai (BR-SHP-05). Bàn giao lại chỉ được khi Vận đơn `creation_failed`; Cờ cũ giữ để Staff gỡ (Ticket 33). Nếu GHN tạo xong khi đơn đã `CANCELLED`, `checkout` gắn Cờ `shipment_exception` (`details.reason = created_for_cancelled_order`) rồi gọi `cancelShipment` (business/05 §4.5).

### 5.2. Cập nhật trạng thái giao

Webhook (`source = webhook`) và Đối soát (`source = reconciliation`) cùng ghi vào `shipment_events` — UK `(shipment_id, dedup_key)` nên sự kiện trùng chỉ lưu một lần — rồi đi chung một đường xử lý: ánh xạ `ghn_status` → T11 (`delivered`), T12 (`return`/`returned`), hoặc sự cố (mất, hư, GHN tự huỷ — BR-SHP-08) → `exception` + Cờ `shipment_exception`, đơn giữ `SHIPPING`. Áp dụng xong hoặc bỏ qua (đã qua bước) → đặt `applied_at`; tới sớm → giữ `applied_at` null, tăng `attempts`, đặt `next_attempt_at`; mâu thuẫn → đặt `applied_at`, chỉ ghi log ([`../04-data-flows.md`](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) §9.3). Mọi sự kiện cập nhật `shipments.last_event_at`.

## 6. Sự kiện

Phát: `fulfillment.handover-requested` (consumer: `checkout` tạo Vận đơn và chuyển T10), `fulfillment.shipment-created` (chưa có consumer; Ticket 35 gửi thông báo). Payload chỉ `{ orderId }`. Mục tiêu sau (Ticket 128): `fulfillment.shipment-delivered`, `fulfillment.returned-to-sender`, `fulfillment.shipment-exception`.

Lắng nghe: `ordering.order-cancelled` — huỷ Vận đơn nếu đã tạo.

## 7. Job

| Job                                                                                        | Tần suất                                                                             |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Đối soát trạng thái Vận đơn (`creation_unknown` và Vận đơn chưa ở trạng thái cuối) với GHN | Mỗi 15 phút **[Lựa chọn vận hành MVP; không phải cam kết quota API hay SLA độ mới]** |
| Thử lại `shipment_events` chưa áp dụng (`applied_at IS NULL AND next_attempt_at <= now`)   | Mỗi phút                                                                             |

## 8. Bao phủ nghiệp vụ

BR-SHP-01..08, BR-ORD-04, US-303, US-603, US-609 (phát hiện), US-1004; business/05 T10–T12, T14, §4.2, §4.5, §4.7.

## 9. Câu hỏi mở

- GHN sandbox có nhận tên phường/tỉnh của danh mục 127 không (GHN cần tên đúng danh mục của GHN); gói từ 20 kg cần kích thước `items[]`.
- Thời hạn lưu `raw_payload` — chờ pháp chế/kế toán ([`../../business/06-compliance.md`](../../business/06-compliance.md) §5).
- Danh sách mã trạng thái GHN được coi là "sự cố".

## 10. Tích hợp GHN

### 10.1. Các API dùng

| Việc                | Khi nào                     | Quy tắc                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tính phí ship       | Tính thử và đặt đơn         | Theo địa chỉ giao + tổng cân nặng; kích thước gói mặc định cấu hình được (BR-SHP-01). GHN lỗi/timeout → **Phí ship dự phòng** 30.000đ và gắn Cờ "phí ship dự phòng" (BR-SHP-02). Miễn phí ship khi Tạm tính sau Voucher ≥ ngưỡng 500.000đ (BR-SHP-03/04)                                                                                                                                                                                                                                                                                                                                                                                                                |
| Tạo Vận đơn         | Staff bàn giao              | Chạy nền qua outbox. `POST /shiip/public-api/v2/shipping-order/create`, header `Token`, `ShopId`; `is_new_to_address` + tên phường/tỉnh; `weight` = tổng cân nặng; `service_type_id` 2 (< 20 kg) hoặc 5 (≥ 20 kg); `payment_type_id` 1 (shop trả phí); `required_note` theo cấu hình. HTTP 4xx trừ 408/429 → thất bại: giữ `PACKING` + Cờ. Timeout, 5xx, 408, 429, lỗi mạng → `creation_unknown`, outbox thử lại và Đối soát chốt (không coi là thất bại, business/05 §4.5). Thành công → `SHIPPING` (T10). Bàn giao lại **dùng lại** Vận đơn đó — idempotency theo Mã đơn (BR-SHP-05). COD: thu hộ = Tổng tiền với đơn COD, 0 với đơn đã thanh toán online (BR-SHP-07) |
| Webhook trạng thái  | GHN đẩy                     | Ticket 128. Đường cập nhật trạng thái chính: xác minh nguồn (secret header `GHN_WEBHOOK_SECRET`), lưu sự kiện thô, ánh xạ sang T11/T12 hoặc Cờ sự cố (BR-SHP-06, BR-SHP-08)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Đối soát trạng thái | Polling GHN mỗi **15 phút** | Cơ chế dự phòng để bù webhook bị mất; không thay thế webhook. Đây là chu kỳ vận hành cố định của MVP, không phải cam kết quota API hay SLA độ mới vì tài liệu công khai của GHN không xác nhận các giới hạn đó.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Polling chỉ đối soát các Vận đơn cần kiểm tra; ghi vào cùng inbox với webhook (§5.2). Lỗi truy vấn giữ nguyên trạng thái và retry có backoff; giới hạn 10 lần / 24 giờ, cảnh báo kỹ thuật và xử lý sự kiện sai thứ tự theo [luồng dữ liệu §9.3, §12](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự).

### 10.2. Địa chỉ 2 cấp và ánh xạ sang GHN

- Địa chỉ giao hàng theo **2 cấp: tỉnh/thành phố và phường/xã**, theo sắp xếp đơn vị hành chính từ 07/2025, kèm địa chỉ chi tiết (BR-ORD-04). Hệ thống lưu danh mục đơn vị hành chính của riêng mình.
- Ticket 32 gửi địa chỉ 2 cấp trực tiếp (`is_new_to_address: true`, `to_ward_name`, `to_province_name` lấy từ danh mục), không có bảng ánh xạ.
- API tính phí nhận `to_ward_id_v2` (ID riêng của GHN), nên Ticket 129 thêm bảng **ánh xạ phường/xã → ID và tên 2 cấp của GHN** (không có quận), đồng bộ theo tên từ danh mục GHN v3, và US-1004; Ticket 130 dùng bảng này. Nếu sandbox từ chối tên của danh mục 127 khi tạo đơn, 32 lấy tên GHN từ bảng này.
