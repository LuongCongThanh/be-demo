---
status: done
pr: https://github.com/LuongCongThanh/be-demo/pull/120
blocked-by: []
---

# Tính thử và đặt đơn COD

## Yêu cầu

**What to build:** Buyer có thể nhận Quote chính xác, xác nhận và đặt đơn COD trong khi hệ thống trừ tồn kho, áp Voucher, tính phí ship và tạo bản ghi đơn atomic.

**Blocked by:** — (vertical slice nhận dòng hàng trực tiếp)

- [x] Checkout nhận địa chỉ tỉnh/thành và phường/xã; dùng phí ship dự phòng 30.000đ cho slice hiện tại.
- [x] Quote hết hạn sau 15 phút, không giữ hàng; lưu snapshot dòng, giá, Voucher, phí ship và tổng.
- [x] Tính miễn phí ship sau Voucher từ ngưỡng mặc định 500.000đ.
- [x] Khi đặt đơn, backend tính lại và từ chối thay đổi giá, Voucher, tồn kho, phí ship hoặc tổng so với Quote đã xác nhận.
- [x] Quote nhận tối đa một Voucher; Voucher chỉ giảm Tạm tính.
- [x] COD chỉ được chốt khi Tổng tiền không vượt mặc định 10.000.000đ; một giao dịch trừ tồn, ghi Hàng chờ xuất và Voucher usage.
- [x] Placement yêu cầu Idempotency-Key; cùng key khác body trả 409 và retry đúng cùng key không tạo đơn trùng.

### Ghi chú phạm vi source

Cart backend chưa được triển khai ở task 26, nên endpoint quote nhận các dòng Biến thể trực tiếp thay vì đọc Cart; GHN integration và cấu hình phí vận chuyển thuộc phần tích hợp tiếp theo. Trong slice hiện tại, quote/đơn ghi rõ cờ sử dụng phí dự phòng. Địa chỉ được lưu theo hai mã hành chính, chưa xác minh mã với danh mục tỉnh/phường.

## Kế hoạch

### Guide 28: Tính thử và đặt đơn COD (`guide.md`)

#### Hợp đồng API

API có tiền tố `/api/v1`. Khách vãng lai gọi không cần token; Customer có thể gửi Bearer token để gắn `user_id` vào quote và Order. Tài khoản nội bộ không được dùng checkout.

##### 1. Tạo quote

`POST /api/v1/checkout/quote`

```json
{
  "items": [{ "variantId": "0193e4d4-0b53-7a8b-9f2d-c2a4dcab249f", "quantity": 2 }],
  "contactName": "Nguyen Van A",
  "contactPhone": "0901234567",
  "contactEmail": "buyer@example.com",
  "shippingProvinceCode": "79",
  "shippingWardCode": "26734",
  "shippingAddress": "123 Nguyen Hue",
  "voucherCode": "SALE10"
}
```

Response gồm `quoteId`, snapshot các dòng, số lượng bán được, Giá bán/giá khuyến mãi, Tạm tính, giảm Voucher, phí ship, tổng, quyền COD và `expiresAt`. Quote hết hạn sau 15 phút và không giữ hàng. Mỗi biến thể chỉ xuất hiện một lần, số lượng từ 1 đến 10.

##### 2. Đặt COD

`POST /api/v1/checkout/orders/COD`

Header bắt buộc: `Idempotency-Key: <unique-key>`.

```json
{ "quoteId": "0193e4d4-0b53-7a8b-9f2d-c2a4dcab249f" }
```

Cùng key + cùng body trả lại response đã lưu; cùng key với body khác trả `409`. Quote thay đổi/hết hạn/đã dùng, thiếu hàng hoặc vượt hạn mức COD đều không tạo Order. Một transaction khóa dữ liệu, tính lại fingerprint, trừ tồn, ghi `awaiting_dispatch_items`, tạo Order + snapshot, ghi Voucher usage và lưu response idempotency.

#### Giá trị mặc định

| Quy tắc                          |        Giá trị |
| -------------------------------- | -------------: |
| Quote TTL                        |        15 phút |
| Phí ship dự phòng                |     30.000 VND |
| Ngưỡng miễn phí ship sau Voucher |    500.000 VND |
| Hạn mức COD                      | 10.000.000 VND |

Tạm tính dùng giá khuyến mãi đang hiệu lực; Voucher chỉ giảm Tạm tính, phần giảm được phân bổ vào các dòng theo tỷ lệ. Số lượng bán được = `inventory.quantity - inventory.reserved_quantity`.

Các số tiền được trả về dưới dạng số nguyên JSON; quote vượt miền số nguyên an toàn của JavaScript bị từ chối để tránh sai lệch làm tròn.

#### Kiểm thử và migration

```bash
npx prisma validate --config prisma7.config.ts
npx prisma migrate status --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npm run prisma:generate
npx vitest run src/modules/checkout
npm run typecheck
npm run test
npm run build
npm run openapi:write
```

Khi GHN và Cart được triển khai, thay nguồn dòng hàng bằng Cart và thay phí dự phòng luôn dùng bằng phí GHN khi thành công; fallback vẫn giữ nguyên khi provider lỗi.

### Plan 28: Tính thử và đặt đơn COD (`plan.md`)

#### Mục tiêu

Hoàn thiện đường đi từ yêu cầu tính giá đến đặt đơn COD: quote có hạn 15 phút, giá/tồn kho/Voucher được tính lại tại lúc đặt, tồn kho và Hàng chờ xuất thay đổi nguyên tử, retry an toàn bằng `Idempotency-Key`.

#### Phạm vi triển khai

1. Mở rộng schema Order để lưu đơn Guest/Customer và snapshot dòng hàng; thêm `CheckoutQuote`, `IdempotencyKey`, `VoucherUsage` và `AwaitingDispatchItem`.
2. Tạo migration tương thích dữ liệu Order legacy; giữ các migration đã áp dụng bất biến.
3. Thêm `POST /api/v1/checkout/quote` và `POST /api/v1/checkout/orders/COD`, DTO validation, OpenAPI và xác thực Customer tuỳ chọn.
4. Tính giá khuyến mãi, Voucher, phí ship dự phòng, hạn mức COD; so fingerprint và ghi Order trong một transaction.
5. Thêm unit test cho phép tính và service; cập nhật module docs, guide, report, metric và bảng kế hoạch.
6. Chạy Prisma validation/migration, lint, typecheck, unit tests, OpenAPI và build; sau khi hoàn tất mới push và tạo PR.

#### Rủi ro và quyết định

- Task 26 (Cart) và Task 27 (quản lý Inventory) chưa có API/service; để không chặn vertical slice, quote nhận các dòng Biến thể trực tiếp. Khi Cart hoàn tất, chỉ thay nguồn `items`; không giữ hàng ở bước quote.
- GHN chưa được tích hợp; dùng fallback cố định 30.000đ và ghi `shipping_fee_fallback`. Ngưỡng miễn phí ship mặc định 500.000đ, hạn mức COD mặc định 10.000.000đ.
- Các thay đổi nhiều bảng chỉ dùng `tx`; khóa Biến thể, tồn kho, quote và Voucher theo thứ tự ổn định. Idempotency response chỉ được commit cùng Order.

## Kết quả

### Report 28 (`report.md`)

- **PR:** [#120](https://github.com/LuongCongThanh/be-demo/pull/120)
- **Trạng thái:** Hoàn tất vertical slice COD; tiếp tục theo dõi các tích hợp Cart/GHN.

#### Đã làm

- Thêm `CheckoutQuote`, `IdempotencyKey`, `VoucherUsage`, `AwaitingDispatchItem` và mở rộng Order/OrderItem cho Customer/Guest, địa chỉ giao hàng, số tiền VND và snapshot dòng hàng.
- Hai migration mở rộng Order tương thích dữ liệu legacy và thêm Hàng chờ xuất; Prisma schema/client đã đồng bộ với PostgreSQL.
- Thêm `POST /api/v1/checkout/quote` và `POST /api/v1/checkout/orders/COD`, validation, xác thực Customer tuỳ chọn và hợp đồng OpenAPI.
- Quote lưu fingerprint trong 15 phút; giá khuyến mãi, tồn khả dụng, Voucher, phí ship và tổng được tính lại lúc đặt. Giao dịch đặt COD khoá dữ liệu liên quan, trừ tồn, ghi Hàng chờ xuất/Order/Voucher usage và response idempotency nguyên tử.
- Phép tính tiền dùng số nguyên chính xác; từ chối quote vượt miền số an toàn của hợp đồng API thay vì làm tròn im lặng.
- Kết thúc Sale Price cũng khoá Biến thể và đọc lại trạng thái trong transaction để không đua với checkout đang xác nhận giá.
- Dùng fallback phí ship 30.000đ, miễn ship từ 500.000đ sau Voucher, hạn mức COD mặc định 10.000.000đ. Cập nhật các quy tắc nghiệp vụ, hướng dẫn, kế hoạch và tài liệu module ordering.

#### Xác minh

- `npx prisma validate --config prisma7.config.ts`: pass.
- `npx prisma migrate deploy --config prisma7.config.ts`: pass; 21 migrations applied.
- `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code --config prisma7.config.ts`: no difference.
- `npx vitest run src/modules/checkout`: 2 files, 12 tests pass.
- Checkout e2e với PostgreSQL: 1 file, 4 tests pass (Guest, Customer, concurrent idempotency, stale quote, Voucher usage/COD limit).
- `npm run test`: 45 files, 315 tests pass.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run openapi:write`: pass. Lint có một warning có sẵn ngoài task tại `email-throttler.guard.ts`.

#### Phạm vi còn lại

- Task 26 chưa có Cart backend nên request quote nhận dòng hàng trực tiếp; sau này thay nguồn dòng bằng Cart.
- GHN chưa tích hợp; slice này luôn dùng và ghi cờ phí dự phòng, chưa xác minh mã tỉnh/phường hay cấu hình phí từ Admin.
- Việc gắn Guest Order theo email đã xác thực, email xác nhận đơn và vòng đời huỷ/thu COD thuộc các task identity/notification/payment tiếp theo.

### Metric 28: Tính thử và đặt đơn COD (`metric.md`)

#### Kết quả kiểm thử và build

| Chỉ số                             |                      Kết quả |
| ---------------------------------- | ---------------------------: |
| Checkout unit test                 |                   12/12 pass |
| Checkout e2e test (PostgreSQL)     |                     4/4 pass |
| Unit suite toàn repo               |    315 tests / 45 files pass |
| Prisma migrations                  | 21 applied; schema diff rỗng |
| Typecheck / lint / build / OpenAPI |                         pass |

Lint vẫn in một warning đã có từ trước tại `src/modules/identity/auth/guards/email-throttler.guard.ts`; không có warning checkout.

#### Token (đo bằng script)

Lệnh: `npm run tokens -- latest --md`
Session: `d09cce61-19a1-4f9f-b922-aa738277b5a7`

| Loại         | Messages |   Input | Cache write |    Cache read |     Output |
| ------------ | -------: | ------: | ----------: | ------------: | ---------: |
| code         |        1 |       2 |         700 |       128,652 |        726 |
| test         |        0 |       0 |           0 |             0 |          0 |
| docs         |        1 |       2 |         211 |       148,781 |      3,806 |
| other        |        1 |       2 |         391 |       114,266 |      2,365 |
| explore/chat |       44 |     120 |     346,185 |     5,330,243 |     20,980 |
| **TOTAL**    |   **47** | **126** | **347,487** | **5,721,942** | **27,877** |
