---
status: accepted
date: 2026-12-21
implementation: done
supersedes: []
superseded-by: []
---

# `inventory` đọc Biến thể và tên người thực hiện qua Port, ghép ở composition root

## Bối cảnh

Màn Tồn kho của CMS cần hai API đọc (Ticket 51, gộp 65): danh sách Tồn kho theo Biến thể (SKU, tên Sản phẩm, size, màu; tìm theo SKU hoặc tên, lọc Số lượng bán được dưới ngưỡng, phân trang trong DB) và sổ biến động (SKU, tên người thực hiện). Số liệu tồn thuộc `inventory`; SKU, tên Sản phẩm, size, màu thuộc `catalog`; họ tên thuộc `user-profile` (ADR 0023). Chiều gọi hiện có (`module-architecture-conventions.md` §7) cho `catalog → inventory`, còn `inventory` không gọi module nghiệp vụ nào. Đọc thẳng bảng của module khác trái quy tắc sở hữu bảng (ADR 0015).

Người dùng chọn phương án ngày 2026-12-21.

## Quyết định

- Hai endpoint ở `inventory` (`/admin/inventory`, `/admin/inventory/movements`).
- `inventory` khai hai Port trong `services/contracts/`: `VariantDirectory` (tìm và phân trang Biến thể theo `q` và tập id cho trước; mô tả Biến thể theo id) và `ActorDirectory` (họ tên theo id Tài khoản). `inventory` không import `catalog` hay `user-profile`.
- Adapter là service công khai của module sở hữu dữ liệu: `CatalogService` (thêm hàm) và `UserProfileService` (lần đầu `user-profile` export một service). Composition root `src/composition/inventory-directories.module.ts` ghép Port với hai service, như `consent-evidence.module.ts` (ADR 0026).
- Lọc dưới ngưỡng: `inventory` tính tập id có Số lượng bán được dưới ngưỡng, `catalog` tìm, sắp và phân trang trong tập đó bằng SQL. Không lọc trên bộ nhớ sau khi phân trang.

## Các phương án đã cân nhắc

- `catalog` phục vụ hai endpoint, gọi `InventoryService`: `catalog` phải biết màn Tồn kho và cần thêm chiều `catalog → user-profile` chỉ để lấy tên người thực hiện.
- CMS tự ghép với `GET /admin/products`: không tìm theo SKU hay tên trong DB được, không có `actorName` như ticket đã chốt.
- Đọc thẳng bảng `product_variants`, `users` bằng SQL: trái ADR 0015.

## Hệ quả

- Ở runtime `inventory` dùng dữ liệu `catalog`, khớp chiều đích `inventory --> catalog` của `01-system.md` §8; ở code chiều import vẫn là `catalog → inventory`, Port đảo phụ thuộc như ADR 0026.
- `UserProfileModule` export `UserProfileService`; hàm công khai chỉ đọc cột hồ sơ của `users`.
- Module khác cần cùng dữ liệu dùng Port của mình, không dùng lại Port của `inventory`.

## Trạng thái triển khai

Đã triển khai ở Ticket [51](../../supporting/plan/tasks/done/51-order-stock-movements-and-inventory-history.md): Port `VariantDirectory`, `ActorDirectory` trong `src/modules/inventory/services/contracts/`, ghép ở `src/composition/inventory-directories.module.ts`.
