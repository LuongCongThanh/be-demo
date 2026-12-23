---
status: todo
pr:
blocked-by: []
---

# Danh mục đơn vị hành chính 2 cấp: bảng `provinces`, `wards` và API public

Cross-repo blocked by: —

## Yêu cầu

**Nguồn:** BR-ORD-04, [fulfillment.md §2, §4, §10.2](../../../../canonical/architecture/modules/fulfillment.md), [11-database.md `provinces`, `wards`](../../../../canonical/architecture/11-database.md). Storefront spec 52 (đặt đơn COD qua API thật) đang chặn vì thiếu endpoint này.

**Vấn đề.** Thiết kế có bảng `provinces`, `wards` và `GET /provinces`, `GET /provinces/:code/wards` (public), nhưng `src/` và schema Prisma chưa có, và chưa Contract Version nào chứa hai endpoint. Hệ quả:

- `POST /checkout/quote` (`checkout-input.ts`) và `/me/addresses` nhận mọi `provinceCode`/`wardCode` không rỗng, kể cả mã không tồn tại hoặc phường không thuộc tỉnh.
- Storefront và CMS không có nguồn để người dùng chọn tỉnh/thành và phường/xã, nên form địa chỉ 2 cấp không làm được.
- `ghn_ward_mappings` của Ticket 32 cần `wards` để có khoá ngoại.

**Phạm vi.**

- [ ] Bảng `provinces` và `wards` theo [11-database.md](../../../../canonical/architecture/11-database.md): `code` text PK (mã hành chính), `wards.province_code` FK → `provinces` có index, `name`, `is_active`. Thuộc module `fulfillment`.
- [ ] Nạp danh mục theo sắp xếp đơn vị hành chính từ 07/2025 (34 tỉnh/thành và các phường/xã), từ một file dữ liệu trong repo ghi rõ nguồn và ngày lấy. Chạy lại không tạo bản trùng; đơn vị bị bỏ thì `is_active = false`, không xoá.
- [ ] `GET /api/v1/provinces`: danh sách `{ code, name }` của tỉnh/thành đang hoạt động, sắp theo tên tiếng Việt. Public, không cần Bearer.
- [ ] `GET /api/v1/provinces/{code}/wards`: danh sách `{ code, name }` của phường/xã đang hoạt động thuộc tỉnh đó, sắp theo tên. Tỉnh không có hoặc không hoạt động trả 404.
- [ ] Hai endpoint trả header cho phép client và CDN cache (danh mục ít đổi); mức rate limit đủ cho một người chọn địa chỉ nhiều lần mà không chạm 429.
- [ ] `POST /checkout/quote` và `POST`/`PATCH /me/addresses` trả 400 khi mã tỉnh không có hoặc không hoạt động, mã phường không có hoặc không hoạt động, hoặc phường không thuộc tỉnh.
- [ ] Hai path vào `docs/openapi/openapi.json` (thêm path là thay đổi không phá tương thích, tăng patch).
- [ ] Kiểm thử: nạp danh mục chạy lại không trùng, hai endpoint (kể cả 404 và chỉ trả đơn vị đang hoạt động), quote và sổ địa chỉ từ chối mã sai hoặc phường lệch tỉnh. Fixture đang dùng mã mẫu (`79`, `26734` trong `checkout.spec.ts`, `buyer-orders.service.spec.ts`, `admin-orders.e2e-spec.ts`) phải khớp danh mục đã nạp.
- [ ] Cập nhật `fulfillment.md` §4 và `11-database.md` theo code.

**Ngoài phạm vi.** `ghn_ward_mappings`, ánh xạ sang GHN và US-1004 (Ticket 32). Tính phí ship thật theo phường. Tên tiếng Anh cho đơn vị hành chính. Màn hình Admin sửa danh mục.

**Câu hỏi mở (chốt trước khi bắt đầu).**

1. Nguồn dữ liệu chính thức cho danh mục sau 07/2025, và ai cập nhật khi có thay đổi.
2. Ràng buộc khoá ngoại ở DB cho `customer_addresses.province_code` và `orders.shipping_province_code`/`shipping_ward_code` (11-database.md đã ghi FK), hay chỉ kiểm ở tầng ứng dụng. Dữ liệu đã có có thể chứa mã không thuộc danh mục mới; nếu thêm FK thì cần bước đối soát trước migration.
3. Lỗi mã sai có `code` riêng trong `ErrorResponseDto` không, để client chỉ ra đúng trường (Storefront đã đề xuất thêm `code` cho lỗi giỏ, quote và đặt COD).
4. Ticket 32 thêm `127-administrative-units-api` vào `blocked-by` (`ghn_ward_mappings` cần FK → `wards`).

**Tiêu chí hoàn tất.**

- [ ] Tag Contract Version mới chứa hai path, OpenAPI khai báo không cần Bearer.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.
