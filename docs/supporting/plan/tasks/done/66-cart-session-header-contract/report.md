# Report: 66 khai header `X-Cart-Session` trong API Contract

## Đã làm

- `src/modules/cart/storefront/controllers/cart-session.decorator.ts`: hằng `CART_SESSION_HEADER` và hai decorator `ApiOptionalCartSession()` (bốn route giỏ vãng lai) và `ApiRequiredCartSession()` (`POST /cart/merge`, kèm 400 khi thiếu header). `sessionId()` và message lỗi dùng hằng; chuỗi `X-Cart-Session` chỉ còn một lần trong `src/`.
- `CartResponseDto` (`storefront/dto/cart-response.dto.ts`): response của bốn route vãng lai trước đây không có schema; giờ có, gồm `sessionId` với mô tả là giá trị gửi lại trong header. `POST /cart/merge` giữ response 201 (chỉ mô tả).
- `docs/openapi/openapi.json` sinh lại bằng `npm run openapi:write` (sau `npm ci` cho khớp lockfile).
- Hành vi, status code và message không đổi.

## Kiểm tra

- Unit: `cart-session.decorator.spec.ts` đọc contract đã sinh: 4 route có header không bắt buộc, `merge` bắt buộc và có 400 + 201, route giỏ Customer không có header, `CartResponseDto` có `sessionId`. `npm test`: 447 đạt.
- `npm run test:e2e` (PostgreSQL 17, Redis 8): 205 đạt, 1 skipped (có sẵn).
- `lint`, `lint:boundaries:check`, `typecheck`, `prettier --check` đạt.

## Contract Version: minor, không phải patch

`oasdiff 1.39.0 breaking` (bản CI dùng) so với contract trên `dev`:

```text
error [new-required-request-parameter] in API POST /api/v1/cart/merge
      added the new required `header` request parameter `x-cart-session`
```

Mọi thay đổi khác là `info` (header không bắt buộc, thêm media type cho response). oasdiff xếp header bắt buộc mới là breaking, nên CI sẽ phát hành bản **minor** kế tiếp, không phải patch như spec dự kiến.

Spec yêu cầu cả `required: true` cho `merge` lẫn bản patch; hai điều này mâu thuẫn. Chọn `required: true` vì nó đúng với hành vi đang chạy (thiếu header đã trả 400 từ trước), và không consumer nào hỏng: Storefront chưa gọi `merge` (giỏ còn chạy MSW tới storefront#51), CMS không dùng giỏ. Consumer ghim Contract Version mới nhất theo quyết định 2026-12-01, nên không có số nào ghi cứng phải sửa.
