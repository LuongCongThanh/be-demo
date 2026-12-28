# 130-ghn-live-shipping-fee: Plan

Spec: [130-ghn-live-shipping-fee-spec.md](130-ghn-live-shipping-fee-spec.md) (quyết định: spec mục 5). Mode: full.

Luật: không thêm bảng hay cột; module-architecture §7: không cạnh mới, `checkout ──> fulfillment` đã có; §9 luật 5: `checkout` chỉ import `fulfillment.module.js`, `fulfillment.service.js`; §6: không gọi GHN trong giao dịch; config-environment: hai biến mới khai ở `env.validation.ts` và `.env.example`; strategy *Tên test*: tên mở đầu bằng mã luật, port GHN có fake, e2e route ở `test/storefront/checkout/`; traceability: dòng BR-SHP-01, BR-SHP-02 (U, A) ghi 130, kịch bản "Phí theo cân nặng × số lượng; GHN lỗi hoặc timeout → phí dự phòng + Cờ cần xử lý"; dòng BR-SHP-03 (U) thêm 130, kịch bản "499.999, 500.000, 500.001"; ô PASS ghi ở commit đóng; route không có dòng lỗi mới ngoài 409; đổi `FulfillmentModule` mà worker import nên gate chạy cả spec worker.

Thiết kế: `ShippingFeeService` (`fulfillment`) tìm ánh xạ phường, hỏi GHN, trả `{ fee, isFallback }`. `CheckoutCalculatorService.quoteShipping` quyết định miễn phí ship hay hỏi `fulfillment`. Tính thử gọi nó trong `calculate`; đặt đơn gọi trước khi mở giao dịch, từ Tính thử đã lưu, rồi đưa kết quả vào `calculate`. Fingerprint giữ nguyên công thức nên Tính thử đang mở lúc triển khai vẫn khớp.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01 | port và adapter GHN, `ShippingFeeService`, biến môi trường | `ghn-http.client.spec.ts`, `shipping-fee.service.spec.ts`, `env.validation.spec.ts` | — | — |
| S2 | AC02, AC03, AC04 | checkout, Cờ, dọn dữ liệu e2e, tài liệu | `checkout.spec.ts`, `checkout-pricing.spec.ts` | TC-SHP-041..045 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | ghn-client.port.ts, ghn-http.client.ts, ghn-http.client.spec.ts, fake-ghn-client.ts, shipping-fee.model.ts, shipping-fee.service.ts, shipping-fee.service.spec.ts, fulfillment.service.ts, fulfillment.service.spec.ts, fulfillment.module.ts, env.validation.ts, env.validation.spec.ts, .env.example | tính phí theo ID phường (Q1–Q3) | — | GHN lỗi → phí dự phòng |
| AC02 | place-cod-order.service.ts, checkout.model.ts, checkout.spec.ts, checkout-shipping-fee.e2e-spec.ts, create-test-app.ts, reservation-fixtures.ts, checkout-order-number.e2e-spec.ts, sale-price-lock-order.e2e-spec.ts, cod-receivable.e2e-spec.ts, checkout-race.e2e-spec.ts, inventory-list.e2e-spec.ts, inventory.e2e-spec.ts, checkout-voucher.e2e-spec.ts, checkout.e2e-spec.ts, suits.e2e-spec.ts, shipment-status.e2e-spec.ts, shipment-handover.e2e-spec.ts, shipment-reconciliation.e2e-spec.ts, ghn-ward-mapping-handover.e2e-spec.ts | Cờ cùng giao dịch (Q4, Q5); spec dọn Cờ trước đơn | — | — |
| AC03 | checkout-pricing.ts, checkout-pricing.spec.ts, checkout-calculator.service.ts | đạt ngưỡng thì không hỏi GHN (Q6) | — | — |
| AC04 | checkout-quote.repository.ts, prisma-checkout-quote.repository.ts, checkout-quote.service.ts, fulfillment.md, ordering.md, 0013-checkout-must-match-confirmed-quote.md, 08-operations.md, 11-database.md, 12-configuration.md, traceability.md, README.md, 130-ghn-live-shipping-fee.md | hỏi lại GHN trước giao dịch (Q7, Q8); tài liệu | — | 409 |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| test/support/create-test-app.ts | Tính thử nay gọi GHN; máy có token sẽ gọi GHN thật | truyền `ghn` thì như cũ | `test/**/*.e2e-spec.ts` |
| src/config/env.validation.ts | hai biến mới, tuỳ chọn | biến cũ không đổi | mọi module |

## 2. Tests per AC

Test design: `.delivery/130-ghn-live-shipping-fee/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `ghn-http.client.spec.ts`: body đúng tài liệu GHN, kích thước cấu hình, dịch vụ hàng nặng, hạn chờ riêng, từ chối, lỗi tạm thời, `total` lạ; `shipping-fee.service.spec.ts`: ID phường và cân nặng gửi GHN; `env.validation.spec.ts`: kích thước sai định dạng<br>TC-SHP-041: phí GHN theo cân nặng × số lượng, đơn không có Cờ | — | — | — |
| AC02 | `shipping-fee.service.spec.ts`: lỗi tạm thời, từ chối, chưa ánh xạ → dự phòng; lỗi lạ không bị nuốt; `checkout.spec.ts`: Cờ trong giao dịch<br>TC-SHP-042: ba nguyên nhân, đúng một Cờ, gửi lại không thêm Cờ | — | — | — |
| AC03 | `checkout-pricing.spec.ts`: 499.999, 500.000, 500.001 sau Voucher; `checkout.spec.ts`: đạt ngưỡng không hỏi GHN<br>TC-SHP-043: đơn đạt ngưỡng phí 0, không Cờ | — | — | — |
| AC04 | `checkout.spec.ts`: hỏi GHN trước khi mở giao dịch, phí đổi → 409; Tính thử của người khác hoặc hết hạn không hỏi GHN<br>TC-SHP-044: GHN đổi phí → 409, không tạo gì, Tính thử mới đặt được; TC-SHP-045: GHN lỗi lúc đặt → 409 | — | — | — |

Spec worker chạy kèm: `test/system/outbox.e2e-spec.ts`, `shipment-handover.e2e-spec.ts`, `shipment-handover-race.e2e-spec.ts`, `shipment-reconciliation.e2e-spec.ts`, `shipment-status.e2e-spec.ts`, `shipment-events-race.e2e-spec.ts`.

## 3. Test data (capability `real-api`)

Tắt. `FakeGhnClient` trả phí theo spec; spec e2e tự thêm và xoá ánh xạ của phường 26740.

## 6. Test → evidence map

`evidence-map.json`: TC-SHP-041..045 → AC theo bảng 2.
