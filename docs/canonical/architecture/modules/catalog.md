# Module `catalog`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §1 (BR-CAT-*), [business/03](../../business/03-user-stories.md) E1, E8.

## 1. Trách nhiệm

- Sở hữu: Danh mục nhiều cấp, Sản phẩm, Biến thể size × màu, danh sách size, bảng màu, ảnh theo màu, tìm kiếm/lọc/sắp xếp storefront, số liệu bán chạy.
- Không sở hữu: Giá khuyến mãi (`pricing`), Tồn kho (`inventory`). Storefront hiển thị "Hết hàng" (BR-CAT-08) bằng cách hỏi `inventory`.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.2](../11-database.md#42-catalog).

- `categories` — cây Danh mục
- `products` — Sản phẩm
- `sizes`, `colors` — danh sách size/màu dùng chung
- `product_variants` — Biến thể size × màu, mang SKU và Giá bán
- `size_chart_values` — Bảng số đo theo Loại trang phục × Giới tính (BR-CAT-23, feature `size-chart/`)
- `product_images` — ảnh theo màu
- `fabrics` — danh mục Vải (BR-CAT-24, feature `fabric/`); `product_fabrics` — danh sách Vải của Sản phẩm May đo (BR-CAT-25.2)
- `suit_components` — các món của Bộ vest: tối đa một Áo vest, Quần âu, Gile (BR-CAT-26.2, ADR 0020)
- `style_options` — Kiểu ve, Kiểu cổ (BR-CAT-25.3, feature `style-option/`)
- `product_sales_stats` — số liệu bán chạy 30 ngày

## 3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                                                                                                                            | Dùng bởi                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `CatalogService.getPurchasableVariants(ids, { lockForUpdate?, at? })` → tên Sản phẩm, SKU, size, màu, cân nặng, Giá bán, Giá khuyến mãi đang chạy (đã có từ task 44)           | `cart` (task 45), `checkout` (task 46)        |
| `CatalogService.getVariantSummaries(ids, { at? })` → tên Sản phẩm, SKU, trạng thái Biến thể, Giá bán, Giá khuyến mãi đang chạy, kể cả Biến thể/Sản phẩm đã ngừng bán (task 45) | `cart`                                        |
| `assertVariantSellable(id)` (chưa có)                                                                                                                                          | `cart` (US-202 AC2)                           |
| `markSkuLocked(variantIds)` (chưa có)                                                                                                                                          | `ordering` khi tạo đơn đầu tiên chứa Biến thể |

## 4. API

| Method                   | Path                                                           | Actor                | Ghi chú                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`                    | `/categories`                                                  | mọi người            | Cây danh mục                                                                                                                                                                                                                                             |
| `GET`                    | `/products`                                                    | mọi người            | `category`, `size`, `color`, `priceMin/Max` (theo Giá áp dụng), `q`, `sort` = `newest`/`price_asc`/`price_desc`/`best_selling` (US-101–103); gồm Sản phẩm chỉ May đo (giá = Giá từ) và Bộ vest (giá = tổng các món), lọc size/màu loại chúng (BR-CAT-27) |
| `GET`                    | `/products/slug/:slug`                                         | mọi người            | Biến thể, ảnh theo màu, Giá áp dụng, còn hàng (US-104)                                                                                                                                                                                                   |
| `CRUD`                   | `/admin/categories`                                            | admin                | US-801                                                                                                                                                                                                                                                   |
| `CRUD`                   | `/admin/products`, `/admin/products/:id/variants`              | admin                | US-802; sinh ma trận Biến thể                                                                                                                                                                                                                            |
| `POST`                   | `/admin/products/:id/publish` · `/archive`                     | admin                | US-803                                                                                                                                                                                                                                                   |
| `POST`                   | `/admin/products/:id/images`                                   | admin                | Upload lên object storage, gắn màu                                                                                                                                                                                                                       |
| `CRUD`                   | `/admin/sizes`, `/admin/colors`                                | admin                | US-805; xoá → ẩn nếu đã dùng                                                                                                                                                                                                                             |
| `GET`                    | `/products/:id/size-chart`                                     | mọi người            | Bảng số đo theo Loại trang phục và Giới tính của Sản phẩm, bỏ size ẩn (US-806)                                                                                                                                                                           |
| `GET` · `PUT` · `DELETE` | `/admin/size-charts/:garmentType/:gender` · `/sizes/:sizeId`   | staff đọc, admin sửa | BR-CAT-23; sửa từng dòng size, cm bội 0,5                                                                                                                                                                                                                |
| `GET`                    | `/fabrics`                                                     | mọi người            | Vải đang hiện, lọc `season`, `pattern`, `color` (BR-CAT-24.2)                                                                                                                                                                                            |
| `CRUD`                   | `/admin/fabrics`, `/admin/fabrics/:id/image`                   | quyền Tuỳ chọn SP    | BR-CAT-24; Vải đã gắn Sản phẩm chỉ ẩn, xoá → 409                                                                                                                                                                                                         |
| `CRUD`                   | `/admin/lapel-styles`, `/admin/collar-styles` (+ `/:id/image`) | quyền Tuỳ chọn SP    | BR-CAT-25.3                                                                                                                                                                                                                                              |
| `PUT`                    | `/admin/products/:id/fabrics`                                  | quyền Sản phẩm       | Thay danh sách Vải (BR-CAT-25.2); chi tiết Admin trả `bespoke.fabricIds`, chi tiết công khai trả `bespoke.options` (BR-CAT-25.1)                                                                                                                         |
| `PUT`                    | `/admin/products/:id/suit-components`                          | quyền Sản phẩm       | Thay danh sách món của Bộ vest (BR-CAT-26.2); chi tiết Admin và công khai trả `suitComponents` (US-104 AC5)                                                                                                                                              |

## 5. Luồng

### 5.1. Tìm kiếm (BR-CAT-13)

Chuẩn hoá từ khoá: trim, lowercase, bỏ dấu tiếng Việt (gồm `đ → d`); rỗng → không lọc. Truy vấn `search_name LIKE '%' || :q || '%'` (cột generated, index GIN trigram `pg_trgm`), kết hợp với bộ lọc và sắp xếp. Không fuzzy.

### 5.2. Xoá và lưu trữ

Sản phẩm/Biến thể đã có trong đơn không xoá cứng, chỉ `archived` (BR-CAT-09). Danh mục còn Sản phẩm hoặc Danh mục con → `409` kèm số lượng (ADR 0001).

## 6. Sự kiện

| Phát | Nghe                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------- |
| —    | `ordering.order-placed`, `ordering.order-paid` không cần; số bán chạy tính từ `order_items` bằng job |

## 7. Job

| Job           | Tần suất | Hành vi                                                                                                                           |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Tính bán chạy | Mỗi đêm  | Tổng số lượng Dòng đơn hàng của đơn đã vào `PLACED`, chưa huỷ, không Hoàn hàng, trong 30 ngày (BR-CAT-12) → `product_sales_stats` |

## 8. Bao phủ

BR-CAT-01–13; US-101–104, US-801–803, US-805; ADR 0001.

## 9. Câu hỏi mở

- Đọc dữ liệu đơn cho job bán chạy: qua view do `ordering` cung cấp hay đặt job ở `reporting`? Đề xuất: `reporting` tính và ghi qua interface của `catalog`.

## 10. Bản dịch và ảnh Danh mục (đã triển khai)

Nguồn: [Ticket 24](../../../supporting/plan/tasks/done/24-category-content.md). Bảng: [`categories`, `category_translations`](../11-database.md#categories).

- `GET /categories`, `/categories/:id` nhận `locale` (phải đang bật, mặc định `vi`); slug không đổi khi đổi tên, di chuyển hay đổi locale. Nhánh ẩn không truy cập hoặc lọc được; lọc theo Danh mục cha bỏ nhánh con ẩn.
- `categories.name` là nguồn tiếng Việt, `source_version` tăng khi đổi tên. Bản dịch nằm ở `category_translations` (khoá `category_id` + `locale`); `vi` không phải locale đích, locale khác phải được cấu hình và bật. `nameEn`/`translationStatus` cũ là adapter cho dòng `en`.
- Admin sửa bản dịch bằng chuỗi không rỗng (MANUAL) hoặc `null` (xoá override, về PENDING); retry giữ tên hiện có tới khi dịch xong. Ghi biên tập/retry chạy trong giao dịch, dùng advisory lock chung với bật/tắt locale và khoá dòng Danh mục, rồi ghi có điều kiện theo source version, revision, generation. Contract không trả revision, source version, generation hay lease.
- Worker dịch chỉ chạy khi có `GOOGLE_TRANSLATE_API_KEY`: poll 5 giây, batch 10, lease 60 giây, timeout Google 10 giây; claim/complete có điều kiện nên kết quả cũ không ghi đè sửa tay, đổi tên, retry, tắt locale hay xoá đã commit. Lỗi → FAILED chờ retry. Không gọi HTTP trong transaction; API ghi không đợi dịch.
- Ảnh `thumbnail`/`banner`: presign rồi tải thẳng lên Cloudinary; gắn ảnh kiểm file thật, ≤ 5 MB, JPEG/PNG/WebP; `null` gỡ ảnh.

## 11. Hiện trạng triển khai (as-built)

Route đang có: [API Contract `openapi.json`](../../../openapi/openapi.json). Code dùng tên thư mục của ADR 0024 (`models/`, `services/`, `data/`, `api/`). Chỗ còn khác thiết kế mục tiêu:

- `CatalogService` có `getPurchasableVariants`, `getVariantSummaries` và `assertVariantSellable` (giỏ dùng, [Ticket 105 (gộp 70)](../../../supporting/plan/tasks/done/105-remove-guest-checkout.md)); chưa có `markSkuLocked`.
- Danh sách và chi tiết Sản phẩm hỏi `InventoryService.getAvailability` để trả `readyToWear.inStock` (BR-CAT-08; danh sách một lần mỗi trang); tạo Biến thể gọi `InventoryService.createEmptyLevel` trong cùng giao dịch.
- Chưa có sắp xếp `best_selling` (BR-CAT-12): `sort` chỉ có `newest`, `price_asc`, `price_desc`, `discount_desc`.
- Không có `DELETE` Sản phẩm, Size, Màu: Sản phẩm và Biến thể đổi trạng thái qua `archive`/`unarchive`; chưa có `publish`. Có thêm `GET /products/:id` và route đọc Biến thể riêng ngoài `/products/slug/:slug`.
- Có thêm phần ngoài thiết kế §4: bản dịch và ngôn ngữ Danh mục (`/languages`, `/admin/languages`, `/admin/categories/:id/translations`), ảnh Danh mục (§10).
- Chưa có job tính bán chạy và bảng `product_sales_stats`.

## 12. Object storage cho ảnh Sản phẩm

- Ảnh gắn theo **màu** của Sản phẩm (BR-CAT-05).
- Kho ảnh hiện là **Cloudinary** (adapter `infrastructure/storage/cloudinary.client.ts`, biến `CLOUDINARY_*`). Thiếu biến thì upload/gắn ảnh trả 503 và ảnh không có `url`.
- Upload hai bước, API không truyền byte ảnh:
  1. Back-office gọi `POST /admin/products/:id/images/presign` (Quyền `CATALOG_PRODUCT_MANAGE`), nhận `uploadUrl`, `fields` đã ký và `storageKey` (`products/{productId}/{uuid}`).
  2. Trình duyệt gửi form POST gồm `fields` và file (`file`) thẳng tới `uploadUrl`.
  3. Back-office gọi `POST /admin/products/:id/images` với `storageKey` và `colorId`. API kiểm key đúng tiền tố của Sản phẩm, hỏi kho file có tồn tại, định dạng JPEG/PNG/WebP và không quá 5 MB; sai thì xoá file và trả 422.
- Chữ ký có `overwrite=false`: không ghi đè được ảnh đã kiểm. Cloudinary nhận chữ ký trong 1 giờ (`expiresAt`), API không rút ngắn được.
- Ảnh đọc công khai qua CDN của kho; chỉ ghi qua chữ ký do API cấp. API trả `url` dựng từ `storageKey`, DB chỉ lưu key.
- Xoá ảnh: xoá bản ghi trước, rồi xoá file (best-effort, lỗi chỉ log). File đã upload mà không gắn vào Sản phẩm nằm lại trong kho, dọn sau.
- Đổi sang kho chuẩn S3 (R2 khi chạy thật, MinIO trong docker khi dev, presigned POST) chỉ thay adapter: response `uploadUrl + fields` cùng dạng.
