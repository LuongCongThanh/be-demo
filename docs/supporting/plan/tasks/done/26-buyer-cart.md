---
status: done
pr: #118
blocked-by:
  - 17-access-admin-api
  - 24-category-content
  - 37-customer-identity-profile
---

# Giỏ hàng Buyer và gộp giỏ

## Yêu cầu

**What to build:** Người mua có thể giữ một Giỏ hàng trên storefront, thêm/sửa/xoá đúng Biến thể size × màu, nhận giá hiện tại và gộp Giỏ hàng vãng lai vào tài khoản sau đăng nhập.

**Blocked by:** 17-access-admin-api, 24-category-content, 37-customer-identity-profile

- [x] Guest nhận Giỏ hàng gắn phiên ổn định, hết hạn sau 30 ngày không hoạt động.
- [x] Thêm, sửa và xoá Biến thể giữ số lượng hợp lệ từ 1 đến 10 cho mỗi dòng; giỏ không trừ hoặc giữ Tồn kho.
- [x] Giỏ hiển thị Giá áp dụng hiện tại và báo rõ khi giá thay đổi sau lần thêm trước.
- [x] Đăng nhập gộp hai giỏ theo Khách hàng; cộng dòng trùng, kẹp số lượng mỗi Biến thể theo `min(tổng, Số lượng bán được, 10)` (BR-CRT-03, BR-CRT-05), báo các dòng bị kẹp và đóng giỏ vãng lai.
- [x] Cung cấp unit coverage cho Guest/Customer quantity và merge boundaries; HTTP E2E toàn bộ chờ environment migration.

## Kế hoạch

### Guide 26: Giỏ hàng Buyer (`guide.md`)

- Guest: dùng header `X-Cart-Session`, nhận `sessionId` lần tạo.
- Customer: dùng route `/api/v1/cart/me/*` với access token.
- Merge: `POST /api/v1/cart/merge` với header guest và access token.
- Giỏ không reserve hoặc decrement inventory.

### Plan 26: Giỏ hàng Buyer (`plan.md`)

- [x] Migration guest cart/session/expiry.
- [x] Cart module và endpoints guest/customer.
- [x] Effective sale price và price-change notice.
- [x] Quantity/available stock guards.
- [x] Merge guest cart with customer cart and warnings.

## Kết quả

### Report 26 (`report.md`)

#### Đã làm

- Guest cart session với TTL 30 ngày.
- Add/update/delete cho guest và signed-in customer.
- Effective sale price, regular price và price-change flag.
- Merge transaction theo user, cap 10 và available quantity.

#### Kiểm chứng

- Focused cart unit: 3/3 pass.
- Typecheck: pass.
- Build và OpenAPI: pass.
- Migration/HTTP E2E PostgreSQL chưa chạy trong task này.

### Metric 26 (`metric.md`)

| Hạng mục      | Kết quả   |
| ------------- | --------- |
| Cart unit     | 3/3 pass  |
| Typecheck     | Pass      |
| Build/OpenAPI | Pass      |
| Migration E2E | Chưa chạy |
