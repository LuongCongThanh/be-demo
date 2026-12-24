# Module `fulfillment`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §6, [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md) T10–T12, T14, §4.5, §4.7. Tích hợp GHN: [§10](#10-tích-hợp-ghn). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: danh mục đơn vị hành chính 2 cấp, ánh xạ phường/xã sang GHN, Vận đơn, sự kiện vận chuyển thô.
- Tính phí ship (GHN thời gian thực, Phí ship dự phòng, miễn phí ship theo ngưỡng — BR-SHP-01..04).
- Tạo Vận đơn khi Staff bàn giao, nhận webhook và Đối soát trạng thái giao, phát hiện sự cố.
- Không sở hữu: trạng thái Đơn — báo cho `ordering` qua interface `ordering.onShipmentCreated/Delivered/ReturnedToSender` (T10–T12) và Cờ `shipment_exception`.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.9](../11-database.md#49-fulfillment).

- `provinces`, `wards` — đơn vị hành chính 2 cấp
  - Đã có từ [Ticket 127](../../../supporting/plan/tasks/done/127-administrative-units-api.md): dữ liệu ở `prisma/administrative-units/`, nạp bằng migration. Bảng `ghn_ward_mappings`, `shipments`, `shipment_events` chưa có.
- `ghn_ward_mappings` — ánh xạ phường sang mã GHN
- `shipments` — Vận đơn GHN, một mỗi đơn
- `shipment_events` — inbox thô sự kiện GHN

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                            | Gọi bởi                                                | Ghi chú                                                                                                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quoteShippingFee(address, weightGrams, subtotalAfterVoucher)` | `ordering` (Tính thử, đặt đơn)                         | Trả `{ fee, isFallback }`; GHN lỗi/timeout hoặc phường chưa ánh xạ → Phí ship dự phòng (mặc định 30.000đ), `isFallback` để `ordering` gắn Cờ `shipping_fee_fallback` (BR-SHP-02) |
| `requestHandover(orderId)`                                     | `ordering` (Staff bàn giao)                            | Upsert `shipments` `creating`, ghi outbox `fulfillment.handover-requested`                                                                                                       |
| `hasPendingCreation(orderId)`                                  | `ordering` (guard T9)                                  | `true` khi `creating`/`creation_unknown` (business/05 §4.5)                                                                                                                      |
| `hasShipmentInProgress(orderId)`                               | `ordering` (sửa thông tin giao hàng, BR-ORD-10)        | `true` khi đơn có Vận đơn `creating`, `creation_unknown` hoặc đã tạo xong và chưa huỷ: từ lúc đó thông tin giao hàng chỉ sửa được ở phía GHN                                     |
| `assertDeliveryArea({ provinceCode, wardCode })`               | `ordering` (Tính thử), `user-profile` (sổ địa chỉ)     | Đã có. Tỉnh không có hoặc không hoạt động → 400 `invalid_province`; phường không có, không hoạt động hoặc không thuộc tỉnh → 400 `invalid_ward` (BR-ORD-04)                      |
| `cancelShipment(orderId)`                                      | `ordering` (T14, hoặc Vận đơn tạo xong cho đơn đã huỷ) |                                                                                                                                                                                  |

## 4. API

| Method | Path                                     | Actor  | Ghi chú                                                                                                                                                                                                                                                                                    |
| ------ | ---------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/provinces`, `/provinces/:code/wards`   | public | Đã có. Chọn địa chỉ ở checkout / sổ địa chỉ: `[{ code, name }]` chỉ đơn vị đang hoạt động, tên đầy đủ ("Phường Sài Gòn"), xếp theo tiếng Việt; tỉnh không có hoặc không hoạt động → 404. `Cache-Control: public, max-age=3600, s-maxage=86400` (404 không có header này). 120 request/phút |
| `POST` | `/webhooks/ghn`                          | GHN    | Xác minh token/IP, lưu `shipment_events`, trả `200`                                                                                                                                                                                                                                        |
| `GET`  | `/admin/shipments?orderId=`              | staff  | Trạng thái, lỗi cuối                                                                                                                                                                                                                                                                       |
| `GET`  | `/admin/ghn-ward-mappings?unmapped=true` | admin  | Phường chưa ánh xạ + số đơn có Cờ `shipment_creation_failed` do phường chưa ánh xạ (`order_flags.details`) (US-1004 AC1)                                                                                                                                                                   |
| `PUT`  | `/admin/ghn-ward-mappings/:wardCode`     | admin  | Lưu ánh xạ, ghi `verified_by` (US-1004 AC2)                                                                                                                                                                                                                                                |

## 5. Luồng

### 5.1. Bàn giao và tạo Vận đơn

```mermaid
sequenceDiagram
    actor S as Staff
    participant O as ordering
    participant F as fulfillment
    participant W as worker
    participant G as GHN

    S->>O: POST /admin/orders/:id/hand-over
    O->>F: requestHandover(orderId) → shipments creating + outbox
    W->>F: consume fulfillment.handover-requested
    F->>G: create order (client_order_code = Mã đơn, COD = Tổng tiền)
    alt thành công
        F->>O: onShipmentCreated(ghn_order_code) → T10
    else lỗi xác định
        F->>F: creation_failed + last_error; Cờ shipment_creation_failed (details: lỗi / phường chưa ánh xạ)
    else timeout / không rõ
        F->>F: creation_unknown; Đối soát hỏi GHN theo Mã đơn
    end
```

Idempotency với GHN theo `client_order_code` = Mã đơn, nên bàn giao lại không tạo Vận đơn thứ hai (BR-SHP-05). Nếu GHN báo tạo xong khi đơn đã `CANCELLED`, `fulfillment` tự yêu cầu huỷ Vận đơn và gắn Cờ (business/05 §4.5).

### 5.2. Cập nhật trạng thái giao

Webhook (`source = webhook`) và Đối soát (`source = reconciliation`) cùng ghi vào `shipment_events` — UK `(shipment_id, dedup_key)` nên sự kiện trùng chỉ lưu một lần — rồi đi chung một đường xử lý: ánh xạ `ghn_status` → T11 (`delivered`), T12 (`return`/`returned`), hoặc sự cố (mất, hư, GHN tự huỷ — BR-SHP-08) → `exception` + Cờ `shipment_exception`, đơn giữ `SHIPPING`. Áp dụng xong hoặc bỏ qua (đã qua bước) → đặt `applied_at`; tới sớm → giữ `applied_at` null, tăng `attempts`, đặt `next_attempt_at`; mâu thuẫn → đặt `applied_at`, chỉ ghi log ([`../04-data-flows.md`](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) §9.3). Mọi sự kiện cập nhật `shipments.last_event_at`.

## 6. Sự kiện

Phát: `fulfillment.handover-requested`, `fulfillment.shipment-created`, `fulfillment.shipment-delivered`, `fulfillment.returned-to-sender`, `fulfillment.shipment-exception`.

Lắng nghe: `ordering.order-cancelled` — huỷ Vận đơn nếu đã tạo.

## 7. Job

| Job                                                                                        | Tần suất                                                                             |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Đối soát trạng thái Vận đơn (`creation_unknown` và Vận đơn chưa ở trạng thái cuối) với GHN | Mỗi 15 phút **[Lựa chọn vận hành MVP; không phải cam kết quota API hay SLA độ mới]** |
| Thử lại `shipment_events` chưa áp dụng (`applied_at IS NULL AND next_attempt_at <= now`)   | Mỗi phút                                                                             |

## 8. Bao phủ nghiệp vụ

BR-SHP-01..08, BR-ORD-04, US-303, US-603, US-609 (phát hiện), US-1004; business/05 T10–T12, T14, §4.2, §4.5, §4.7.

## 9. Câu hỏi mở

- GHN có nhận địa chỉ 2 cấp trực tiếp không (quyết định giữ hay bỏ `ghn_ward_mappings`).
- Thời hạn lưu `creation_input` và `raw_payload` — chờ pháp chế/kế toán ([`../../business/06-compliance.md`](../../business/06-compliance.md) §5).
- Danh sách mã trạng thái GHN được coi là "sự cố".

## 10. Tích hợp GHN

### 10.1. Các API dùng

| Việc                | Khi nào                     | Quy tắc                                                                                                                                                                                                                                                                                                                |
| ------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tính phí ship       | Tính thử và đặt đơn         | Theo địa chỉ giao + tổng cân nặng; kích thước gói mặc định cấu hình được (BR-SHP-01). GHN lỗi/timeout → **Phí ship dự phòng** 30.000đ và gắn Cờ "phí ship dự phòng" (BR-SHP-02). Miễn phí ship khi Tạm tính sau Voucher ≥ ngưỡng 500.000đ (BR-SHP-03/04)                                                               |
| Tạo Vận đơn         | Staff bàn giao              | Chạy nền qua outbox. Timeout/không rõ kết quả → Vận đơn `creation_unknown`, Đối soát chốt (không coi là thất bại, business/05 §4.5). Thành công → `SHIPPING` (T10); thất bại → giữ `PACKING` + Cờ. Bàn giao lại **dùng lại** Vận đơn đó — idempotency theo Mã đơn (BR-SHP-05). COD: thu hộ = tổng tiền đơn (BR-SHP-07) |
| Webhook trạng thái  | GHN đẩy                     | Đường cập nhật trạng thái chính: xác minh nguồn (token/IP whitelist theo GHN), lưu sự kiện thô, ánh xạ sang T11/T12 hoặc Cờ sự cố (BR-SHP-06, BR-SHP-08)                                                                                                                                                               |
| Đối soát trạng thái | Polling GHN mỗi **15 phút** | Cơ chế dự phòng để bù webhook bị mất; không thay thế webhook. Đây là chu kỳ vận hành cố định của MVP, không phải cam kết quota API hay SLA độ mới vì tài liệu công khai của GHN không xác nhận các giới hạn đó.                                                                                                        |

Polling chỉ đối soát các Vận đơn cần kiểm tra; ghi vào cùng inbox với webhook (§5.2). Lỗi truy vấn giữ nguyên trạng thái và retry có backoff; giới hạn 10 lần / 24 giờ, cảnh báo kỹ thuật và xử lý sự kiện sai thứ tự theo [luồng dữ liệu §9.3, §12](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự).

### 10.2. Địa chỉ 2 cấp và ánh xạ sang GHN

- Địa chỉ giao hàng theo **2 cấp: tỉnh/thành phố và phường/xã**, theo sắp xếp đơn vị hành chính từ 07/2025, kèm địa chỉ chi tiết (BR-ORD-04). Hệ thống lưu danh mục đơn vị hành chính của riêng mình.
- Nếu API GHN vẫn cần mã tỉnh–quận–phường cũ, hệ thống giữ một bảng **ánh xạ phường/xã → (GHN province_id, district_id, ward_code)**.
- Phường/xã chưa có ánh xạ: tính phí dùng Phí ship dự phòng; tạo Vận đơn không được → đơn gắn Cờ `shipment_creation_failed` (`details` ghi phường chưa ánh xạ). Admin bổ sung ánh xạ trên back-office, rồi Staff bàn giao lại và gỡ cờ (US-1004).
- Nếu khi nghiệm thu sandbox GHN đã nhận địa chỉ 2 cấp trực tiếp thì bỏ bảng ánh xạ và US-1004 (US-1004 AC3).
