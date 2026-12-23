---
status: done
pr: #357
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

- [x] Bảng `provinces` và `wards` theo [11-database.md](../../../../canonical/architecture/11-database.md): `code` text PK (mã hành chính), `wards.province_code` FK → `provinces` có index, `name`, `is_active`. Thuộc module `fulfillment`.
- [x] Nạp danh mục theo sắp xếp đơn vị hành chính từ 07/2025 (34 tỉnh/thành và các phường/xã), từ một file dữ liệu trong repo ghi rõ nguồn và ngày lấy. Chạy lại không tạo bản trùng; đơn vị bị bỏ thì `is_active = false`, không xoá.
- [x] `GET /api/v1/provinces`: danh sách `{ code, name }` của tỉnh/thành đang hoạt động, sắp theo tên tiếng Việt. Public, không cần Bearer.
- [x] `GET /api/v1/provinces/{code}/wards`: danh sách `{ code, name }` của phường/xã đang hoạt động thuộc tỉnh đó, sắp theo tên. Tỉnh không có hoặc không hoạt động trả 404.
- [x] Hai endpoint trả header cho phép client và CDN cache (danh mục ít đổi); mức rate limit đủ cho một người chọn địa chỉ nhiều lần mà không chạm 429.
- [x] `POST /checkout/quote` và `POST`/`PATCH /me/addresses` trả 400 khi mã tỉnh không có hoặc không hoạt động, mã phường không có hoặc không hoạt động, hoặc phường không thuộc tỉnh.
- [x] Hai path vào `docs/openapi/openapi.json` (thêm path là thay đổi không phá tương thích, tăng patch).
- [x] Kiểm thử: nạp danh mục chạy lại không trùng, hai endpoint (kể cả 404 và chỉ trả đơn vị đang hoạt động), quote và sổ địa chỉ từ chối mã sai hoặc phường lệch tỉnh. Fixture đang dùng mã mẫu (`79`, `26734` trong `checkout.spec.ts`, `buyer-orders.service.spec.ts`, `admin-orders.e2e-spec.ts`) phải khớp danh mục đã nạp.
- [x] Cập nhật `fulfillment.md` §4 và `11-database.md` theo code.

**Ngoài phạm vi.** `ghn_ward_mappings`, ánh xạ sang GHN và US-1004 (Ticket 32). Tính phí ship thật theo phường. Tên tiếng Anh cho đơn vị hành chính. Màn hình Admin sửa danh mục.

**Quyết định (chủ dự án chốt 2026-12-24).**

1. Nguồn: [ThangLeQuoc/vietnamese-provinces-database](https://github.com/ThangLeQuoc/vietnamese-provinces-database) v5.2.0 (giấy phép MIT), chép vào repo kèm nguồn, phiên bản và ngày lấy. Có nghị quyết mới thì dev backend mở PR cập nhật.
2. Nạp danh mục trong migration, không trong `db:seed`: mọi môi trường có danh mục ngay khi API mới chạy. Lần cập nhật sau là một migration mới sinh từ file dữ liệu.
3. Không thêm khoá ngoại từ `customer_addresses` và `orders` sang `provinces`/`wards`: chỉ kiểm ở tầng ứng dụng, dữ liệu cũ giữ nguyên. `wards.province_code` vẫn có khoá ngoại.
4. Lỗi 400 có `code`: `invalid_province` (tỉnh không có hoặc không hoạt động), `invalid_ward` (phường không có, không hoạt động hoặc không thuộc tỉnh).
5. Ticket 32 thêm `127-administrative-units-api` vào `blocked-by`.

**Tiêu chí hoàn tất.**

- [x] OpenAPI chứa hai path và khai báo không cần Bearer. CI gắn tag Contract Version mới sau khi PR merge vào `dev`.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

## Kế hoạch

Spec và plan: `.delivery/tickets/127-administrative-units-api/`. Hai lát: (1) module `fulfillment`, hai bảng, dữ liệu và hai endpoint; (2) kiểm mã ở Tính thử và sổ địa chỉ, sửa fixture và tài liệu.

## Kết quả

- PR #357. Module `fulfillment` có bảng `provinces`, `wards` (migration `20261224090000_administrative_units`) và dữ liệu 34 tỉnh/thành, 3.321 phường/xã (migration `20261224090100_administrative_units_data`, sinh từ `prisma/administrative-units/`).
- `GET /provinces` và `GET /provinces/:code/wards`: public, `Cache-Control: public, max-age=3600, s-maxage=86400`, 120 request/phút; tỉnh không có hoặc không hoạt động trả 404.
- `POST /checkout/quote`, `POST` và `PATCH /me/addresses` trả 400 `invalid_province` hoặc `invalid_ward` qua `FulfillmentService.assertDeliveryArea`. Bước đặt đơn không kiểm lại.
- Mã trước 07/2025 (như `26734`) không còn trong danh mục nên bị từ chối; client lấy mã từ `GET /provinces`.
- Kiểm tra: unit 1155/1155; e2e của Ticket 118/118 (17 spec). Đối chiếu dữ liệu với nguồn thứ hai: khớp mọi mã và tỉnh.
