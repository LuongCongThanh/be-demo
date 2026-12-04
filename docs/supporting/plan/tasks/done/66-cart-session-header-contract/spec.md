---
status: done
pr: #191
blocked-by: []
---

# Khai header `X-Cart-Session` trong API Contract

**Blocked by:** —

**What to build:** Ghi header `X-Cart-Session` của giỏ Khách vãng lai vào API Contract, để Storefront sinh kiểu từ contract thay vì tự đoán. Chỉ sửa tài liệu OpenAPI (decorator Swagger) và `docs/openapi/openapi.json`; hành vi API không đổi.

**Nguồn:** Quyết định của người dùng ngày 2026-12-01: giữ cơ chế header, không chuyển sang cookie, và Backend khai header trong contract. BR-CRT-01, BR-CRT-02 (`docs/canonical/business/04-business-rules.md`). Phát hiện khi viết [ticket 59](../59-cart-e2e/spec.md) và storefront#51.

Work Item: `P0-CON-BE-CART` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- `src/modules/cart/storefront/controllers/cart.controller.ts` đọc `request.headers['x-cart-session']` trong `sessionId()`. Route khách vãng lai (`GET /cart`, `POST /cart/items`, `PATCH|DELETE /cart/items/:itemId`) nhận header không bắt buộc: thiếu header thì tạo giỏ mới. `POST /cart/merge` bắt buộc header, thiếu thì trả 400 `X-Cart-Session is required`.
- Giá trị header là `sessionId` mà Backend trả trong body giỏ vãng lai.
- `docs/openapi/openapi.json` (tag `openapi-v0.7.1` và `openapi-v0.8.0`) không có parameter header này. Mẫu cách khai đã có: `@ApiHeader` của `Idempotency-Key` trong `src/modules/checkout/storefront/controllers/checkout.controller.ts`.

## Việc cần làm

1. Tạo một hằng tên header (ví dụ `CART_SESSION_HEADER = 'X-Cart-Session'`) trong module `cart`, theo cách đặt hằng của module. `sessionId()` và decorator dùng chung hằng đó, không lặp chuỗi.
2. Thêm `@ApiHeader` cho năm route trên:
   - Bốn route khách vãng lai: `required: false`. Mô tả: giá trị `sessionId` lấy từ response trước; không gửi thì Backend tạo giỏ mới và trả `sessionId` mới.
   - `POST /cart/merge`: `required: true`, và thêm `@ApiBadRequestResponse` cho trường hợp thiếu header.
   - Nếu năm route lặp cùng bộ decorator, gom vào một decorator ghép (`applyDecorators`) trong `cart/storefront`. Mỗi decorator một trách nhiệm, không thêm logic vào controller.
3. Kiểm tra DTO response của giỏ vãng lai có `sessionId` và có `@ApiProperty` mô tả nó dùng làm giá trị header. Nếu chưa có, thêm vào.
4. Chạy `npm run openapi:write` để sinh lại `docs/openapi/openapi.json`. Không sửa file này bằng tay.
5. Không đổi hành vi, status code hay message. Thiếu `ParseUUIDPipe` cho `itemId` và lỗi 409 khi giỏ hết hạn nằm ngoài phạm vi (ticket 59 ghi nhận và mở follow-up).

## Tiêu chí nghiệm thu

- [ ] `openapi.json` có parameter `in: header`, `name: X-Cart-Session` trên đúng năm operation. `required` là `true` chỉ ở `POST /cart/merge`.
- [ ] Diff của `openapi.json` chỉ là thêm, nên là thay đổi patch: sau khi merge vào `dev`, CI tự phát hành bản patch kế tiếp của Contract Version mới nhất (ngày 2026-12-01 là `openapi-v0.8.0`, nên sẽ là `openapi-v0.8.1`). Không ghi cứng số trong code hay tài liệu (quyết định 2026-12-01, workspace map `phase-0-decisions`, ticket 01).
- [ ] Chuỗi `X-Cart-Session` chỉ xuất hiện một lần trong `src/` (là hằng).
- [ ] `npm run lint`, `npm run lint:boundaries:check`, `npm run typecheck`, `npm run test` đạt. E2e giỏ hiện có (nếu ticket 59 đã merge) vẫn xanh.
- [ ] `prettier --check` và kiểm tra link Markdown đạt.
