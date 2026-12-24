# 32-ghn-fulfillment: Bàn giao và tạo Vận đơn GHN — Spec

|  |  |
| --- | --- |
| Ticket | [32](../../../docs/supporting/plan/tasks/todo/32-ghn-fulfillment.md) |
| Linked docs | `modules/fulfillment.md` §3–§6; `ordering.md` §3; `11-database.md` (`order_flags`, `shipments`); business/05 §4.5; `sources/research.md` (API GHN) |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | GHN: API công khai; chưa thử sandbox (không có token) |

## 1. What the ticket does

Staff bàn giao đơn ĐANG ĐÓNG GÓI. Worker gọi GHN tạo Vận đơn qua outbox, idempotent theo Mã đơn. Tạo xong thì T10 và xoá Hàng chờ xuất. Lỗi xác định để đơn ở lại và gắn Cờ. Timeout để Vận đơn `creation_unknown`. Huỷ đơn bị chặn khi Vận đơn đang tạo. Giao lần đầu; webhook, polling, Admin ánh xạ và phí ship đã tách sang 128, 129, 130 (Q1).

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Tạo bảng `order_flags` (thuộc `ordering`) | local | — | model, migration (Q9) | prisma | — |
| AC02 | Tạo bảng `shipments` (thuộc `fulfillment`) | local | — | model, migration (Q13) | prisma | — |
| AC03 | Staff bàn giao đơn ĐANG ĐÓNG GÓI; Vận đơn tạo nền qua outbox, `client_order_code` = Mã đơn, COD = Tổng tiền với đơn COD | local + external | GHN tạo đơn | route, outbox consumer, adapter GHN (Q2, Q7, Q10–Q12, Q15, Q18) | checkout admin, fulfillment, worker | — |
| AC04 | Tạo xong thì T10: đơn sang ĐANG GIAO, xoá Hàng chờ xuất cùng giao dịch | local | — | T10 actor SYSTEM, `inventory.clearAwaitingDispatch` (Q19) | checkout, inventory | — |
| AC05 | Tạo thất bại giữ ĐANG ĐÓNG GÓI, Cờ `shipment_creation_failed` ghi lỗi GHN; timeout để `creation_unknown` cho 128 | local | GHN trả lỗi | phân loại lỗi (Q8, Q12) | checkout, fulfillment | — |
| AC06 | Bàn giao lại dùng lại Vận đơn đã tạo, không tạo trùng | local + external | GHN trả lại `order_code` cũ cho `client_order_code` đã dùng | UK `order_id`, chỉ cho bàn giao lại khi `creation_failed` (Q17) | fulfillment | — |
| AC07 | T9 bị từ chối khi Vận đơn `creating`/`creation_unknown`; GHN tạo xong cho đơn đã huỷ thì tự huỷ Vận đơn | local + external | GHN huỷ đơn | guard T9, gọi GHN cancel, Cờ (Q3, Q14) | checkout, fulfillment | — |

To code: AC01–AC07. External: GHN tạo và huỷ đơn (kiểm bằng adapter giả; capability `real-api` tắt).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/orders/:id/hand-over` | new | không body; 202 chi tiết đơn (vẫn `PACKING`); 404; 409 `invalid_transition`, `shipment_in_progress` | AC03, AC06 |
| `POST /admin/orders/:id/cancel` | changed | thêm 409 `shipment_creation_pending` | AC07 |
| GHN `POST /shiip/public-api/v2/shipping-order/create` | external | `is_new_to_address`, tên phường/tỉnh, `client_order_code`, `cod_amount` | AC03, AC06 |
| GHN `POST /shiip/public-api/v2/switch-status/cancel` | external | `order_codes: [ghn_order_code]` | AC07 |

New errors to handle: GHN 4xx (trừ 408/429) → `creation_failed` + Cờ; timeout, 5xx, 408, 429, lỗi mạng → `creation_unknown`, outbox thử lại.

## 4. Screens / modules

- `checkout` (ordering): route bàn giao, consumer `fulfillment.handover-requested`, T10, guard T9, ghi `order_flags`. Điều phối `fulfillment`, `inventory` (Q7).
- `fulfillment`: bảng `shipments`, `requestHandover`, `hasPendingCreation`, `createShipment`, `cancelShipment`, adapter GHN qua port, có fake cho test.
- worker: import module chứa consumer.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | all | Ticket quá lớn | tách 3; tách 2; giữ | tách | 32 = bàn giao + tạo Vận đơn; 128 webhook/polling; 129 Admin ánh xạ; 130 phí ship | user 2026-12-24 | no |
| Q2 | AC03 | Route bàn giao thuộc 32 hay 33 | 32; 33 | 32 | 32 làm route + T10; bỏ dòng khỏi 33 | user 2026-12-24 | no |
| Q3 | AC07 | Mục 4.5 thuộc 32 hay 33 | 32; một phần; 33 | 32 | 32 làm cả guard T9 và tự huỷ Vận đơn | user 2026-12-24 | no |
| Q4 | — | BR-SHP-01/02 không có AC | ticket mới; 32; 128 | ticket mới | Ticket 130 | user 2026-12-24 | no |
| Q5 | AC03 | Địa chỉ gửi GHN | 2 cấp; bảng ánh xạ; cả hai | 2 cấp | `is_new_to_address` + tên phường/tỉnh; không tạo `ghn_ward_mappings`; 129 bắt buộc trước 130 (phí cần ID GHN) | user 2026-12-24 (xem lại PR #359) | no |
| Q6 | — | Xác thực webhook | secret header; IP; cả hai | secret header | `GHN_WEBHOOK_SECRET`, ghi trong Ticket 128 | user 2026-12-24 | no |
| Q7 | AC03–AC07 | `fulfillment` không gọi được ordering | checkout điều phối; event ngược | checkout điều phối | consumer và T10 ở checkout; fulfillment chỉ ghi `shipments`, gọi GHN | default: module-architecture §7 | no |
| Q8 | AC05 | Lỗi nào là "xác định" | theo mã HTTP GHN | 4xx trừ 408/429 | 4xx khác 408/429 → `creation_failed`; còn lại `creation_unknown` + ném lỗi để outbox thử lại | default: research GHN, fulfillment §5.1 | no |
| Q9 | AC01 | `order_flags` thiếu `updated_at` | thêm; không | thêm | thêm `updated_at`; sửa 11-database | default: prisma-conventions | no |
| Q10 | AC03 | Mã trả về của bàn giao | 200; 202 | 202 | 202 + chi tiết đơn như các thao tác Staff khác | default: tạo nền (fulfillment §5.1) | no |
| Q11 | AC03 | Trường gửi GHN không có trong tài liệu dự án | — | `weight` = `total_weight_grams`, `service_type_id` 2/5 theo 20 kg, `payment_type_id` 1 | như đề xuất | default: research GHN, BR-SHP-03 | no |
| Q12 | AC03, AC05 | Cấu hình GHN | bắt buộc; tuỳ chọn | tuỳ chọn | `GHN_API_URL`, `GHN_TOKEN`, `GHN_SHOP_ID`, `GHN_TIMEOUT` (dạng ms, 10s), `GHN_REQUIRED_NOTE`; thiếu → lỗi xác định | default: env.validation, config-environment | no |
| Q13 | AC02 | `creation_input` chứa dữ liệu cá nhân | lưu; không | không | bỏ cột; lưu `carrier_fee` từ `total_fee` | default: business/06 §5 chưa chốt hạn lưu | no |
| Q14 | AC07 | Cờ khi tạo xong cho đơn đã huỷ | `shipment_exception`; `shipment_creation_failed` | `shipment_exception` | `shipment_exception`, `details.reason = created_for_cancelled_order` | default: business/05 §4.5 | no |
| Q15 | AC03 | Quyền bàn giao | `OPERATIONS_ORDER_MANAGE` | như các thao tác Staff | như đề xuất; audit `order.hand-over`, `handed_over_by` | default: ordering.md §4 | no |
| Q16 | AC03 | Bàn giao hàng loạt | có; không | không | chỉ một đơn | default: ordering.md §4 | no |
| Q17 | AC06 | Bàn giao lại khi nào | — | chỉ khi `creation_failed` | `creating`/`creation_unknown`/`created` → 409 `shipment_in_progress`; Cờ cũ để Staff gỡ (33) | default: BR-SHP-05, US-1004 AC2 | no |
| Q18 | AC03 | COD của đơn online | Tổng tiền; 0 | 0 | 0 | default: BR-SHP-07 | no |
| Q19 | AC04 | Sự kiện T10 | phát; không | phát | outbox `fulfillment.shipment-created`, chưa có consumer | default: fulfillment.md §6 | no |
| Q20 | AC03 | Giá trị mặc định `GHN_REQUIRED_NOTE` | CHOXEMHANGKHONGTHU; CHOTHUHANG; KHONGCHOXEMHANG | CHOXEMHANGKHONGTHU | CHOXEMHANGKHONGTHU | user 2026-12-24 | no |

New glossary terms: none.

## 7. Source change history

—
