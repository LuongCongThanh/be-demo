# Thiết kế Database (schema mục tiêu)

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Đây là schema **mục tiêu** cho lần tái cấu trúc toàn bộ source, suy ra từ [`business/`](../business/) (nguồn ưu tiên), [`adr/`](../adr/) và [`architecture/`](./). Không mô tả schema đang migrate. Thuật ngữ theo [GLOSSARY.md](../../../GLOSSARY.md). Quy tắc nghiệp vụ được **tham chiếu** bằng mã `BR-*`, `US-*`, `CMP-*`, ADR và không chép lại ở đây.

## 1. Tổng quan

PostgreSQL, 49 bảng chia theo module (xem [`architecture/02-modules.md`](./02-modules.md)). Mỗi bảng chỉ do **một** module ghi.

| Module             | Bảng                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth               | `users` (cột đăng nhập), `user_auth_providers`, `refresh_tokens`, `auth_email_tokens`, `guest_order_sessions`                                     |
| user-profile       | `users` (cột hồ sơ: họ tên, số điện thoại, ngôn ngữ), `customer_addresses` ([ADR 0023](../adr/0023-split-identity-into-auth-and-user-profile.md)) |
| catalog            | `categories`, `category_translations`, `products`, `sizes`, `colors`, `product_variants`, `product_images`, `product_sales_stats`                 |
| pricing            | `sale_prices`, `vouchers`, `voucher_usages`                                                                                                       |
| cart               | `carts`, `cart_items`                                                                                                                             |
| inventory          | `warehouses`, `inventory_levels`, `inventory_reservations`, `awaiting_dispatch_items`, `inventory_movements`, `stock_counts`                      |
| ordering           | `checkout_quotes`, `orders`, `order_items`, `order_status_history`, `order_flags`                                                                 |
| payments           | `payments`, `payment_notifications`, `cod_collections`                                                                                            |
| refunds-returns    | `refunds`, `returns`, `return_items`                                                                                                              |
| fulfillment        | `provinces`, `wards`, `ghn_ward_mappings`, `shipments`, `shipment_events`                                                                         |
| notifications      | `outbox_events`, `email_logs`                                                                                                                     |
| compliance         | `consents`, `data_erasure_requests`, `data_access_logs`                                                                                           |
| admin-config       | `settings`, `audit_logs`                                                                                                                          |
| hạ tầng dùng chung | `idempotency_keys`                                                                                                                                |

---

## 2. Sơ đồ quan hệ

Chỉ vẽ khoá và quan hệ; cột đầy đủ ở mục 4.

### 2.1. Identity

```mermaid
erDiagram
    USERS ||--o{ USER_AUTH_PROVIDERS : "đăng nhập qua"
    USERS ||--o{ REFRESH_TOKENS : ""
    USERS ||--o{ PASSWORD_RESET_TOKENS : ""
    USERS ||--o{ EMAIL_VERIFICATION_TOKENS : ""
    USERS ||--o{ AUDIT_LOGS : "actor"
    ORDERS ||--o{ GUEST_ORDER_SESSIONS : "quyền tạm"
```

### 2.1a. Customer (target-only)

`customer_addresses` thuộc module `user-profile`. Bảng `users` chia sở hữu theo cột: `auth` ghi email, mật khẩu, `google_subject`, Trạng thái, `session_version`, loại Tài khoản; `user-profile` ghi họ tên, số điện thoại, ngôn ngữ ([ADR 0023](../adr/0023-split-identity-into-auth-and-user-profile.md)). Quan hệ target là User sở hữu nhiều địa chỉ và Ward có thể được tham chiếu bởi nhiều địa chỉ.

```mermaid
erDiagram
    USERS ||--o{ CUSTOMER_ADDRESSES : "sổ địa chỉ"
    WARDS ||--o{ CUSTOMER_ADDRESSES : ""
```

### 2.2. Catalog & pricing

```mermaid
erDiagram
    CATEGORIES ||--o{ CATEGORIES : "parent_id"
    CATEGORIES ||--o{ PRODUCTS : ""
    PRODUCTS ||--o{ PRODUCT_VARIANTS : ""
    SIZES ||--o{ PRODUCT_VARIANTS : ""
    COLORS ||--o{ PRODUCT_VARIANTS : ""
    PRODUCTS ||--o{ PRODUCT_IMAGES : ""
    COLORS ||--o{ PRODUCT_IMAGES : "ảnh theo màu"
    PRODUCTS ||--|| PRODUCT_SALES_STATS : ""
    PRODUCT_VARIANTS ||--o{ SALE_PRICES : ""
    VOUCHERS ||--o{ VOUCHER_USAGES : ""
    ORDERS ||--o| VOUCHER_USAGES : ""
```

### 2.3. Cart & inventory

```mermaid
erDiagram
    USERS ||--o| CARTS : "giỏ active"
    CARTS ||--o{ CART_ITEMS : ""
    PRODUCT_VARIANTS ||--o{ CART_ITEMS : ""
    WAREHOUSES ||--o{ INVENTORY_LEVELS : ""
    PRODUCT_VARIANTS ||--o{ INVENTORY_LEVELS : ""
    ORDERS ||--o{ INVENTORY_RESERVATIONS : ""
    ORDERS ||--o{ AWAITING_DISPATCH_ITEMS : ""
    INVENTORY_LEVELS ||--o{ INVENTORY_MOVEMENTS : ""
    INVENTORY_LEVELS ||--o{ STOCK_COUNTS : ""
```

### 2.4. Ordering, payments, refunds-returns

```mermaid
erDiagram
    USERS |o--o{ ORDERS : "nullable (Khách vãng lai)"
    CHECKOUT_QUOTES ||--o| ORDERS : "khớp Tính thử"
    ORDERS ||--o{ ORDER_ITEMS : ""
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : ""
    ORDERS ||--o{ ORDER_STATUS_HISTORY : ""
    ORDERS ||--o{ ORDER_FLAGS : ""
    ORDERS ||--o{ PAYMENTS : "mỗi lần thử"
    PAYMENTS ||--o{ PAYMENT_NOTIFICATIONS : ""
    ORDERS ||--o| COD_COLLECTIONS : ""
    PAYMENTS ||--o{ REFUNDS : ""
    COD_COLLECTIONS ||--o{ REFUNDS : ""
    ORDERS ||--o{ RETURNS : ""
    RETURNS ||--o{ RETURN_ITEMS : ""
    ORDER_ITEMS ||--o{ RETURN_ITEMS : ""
    RETURNS ||--o| REFUNDS : ""
```

### 2.5. Fulfillment, notifications, compliance

```mermaid
erDiagram
    PROVINCES ||--o{ WARDS : ""
    WARDS ||--o| GHN_WARD_MAPPINGS : ""
    ORDERS ||--o| SHIPMENTS : ""
    SHIPMENTS ||--o{ SHIPMENT_EVENTS : ""
    OUTBOX_EVENTS }o--|| ORDERS : "aggregate_id (không FK)"
    EMAIL_LOGS }o--o| ORDERS : ""
    USERS ||--o{ CONSENTS : ""
    ORDERS ||--o{ CONSENTS : "checkout"
    DATA_ERASURE_REQUESTS }o--o| USERS : ""
    USERS ||--o{ DATA_ACCESS_LOGS : "staff"
```

---

## 3. Nguyên tắc

### 3.1. Khoá và kiểu

- **PK**: `id uuid` (UUID v7, sinh ở app để có thứ tự thời gian), trừ bảng tra cứu có mã tự nhiên ổn định (`provinces.code`, `wards.code`, `settings.key`) và bảng nối. PK tự có index.
- **Mã hiển thị** tách khỏi PK: `orders.code` (BR-ORD-03), `product_variants.sku` (BR-CAT-03), `vouchers.code` (BR-VCH-09). Không lộ UUID nội bộ làm mã nghiệp vụ.
- **Tiền** là `bigint` VND, số nguyên, `CHECK (>= 0)` hoặc `> 0` theo quy tắc. Không dùng `numeric`/float (BR-CAT-04, BR-VCH-10).
- **Thời gian**: `timestamptz`, lưu UTC; ngày nghiệp vụ (doanh thu) quy đổi sang giờ Việt Nam khi truy vấn (BR-REV-01). Mọi bảng ghi có `created_at`, `updated_at`.
- **Enum**: PostgreSQL enum (Prisma `enum`) cho tập giá trị đóng do code quyết định (trạng thái Đơn, Thanh toán…). Danh sách do Admin quản lý (size, màu) là **bảng**, không phải enum.
- **JSON**: `jsonb` chỉ cho dữ liệu thô từ bên ngoài (`raw_payload`), snapshot không truy vấn theo field, và cấu hình.

### 3.2. Xoá dữ liệu

- Không xoá cứng dữ liệu đã xuất hiện trong đơn: Sản phẩm/Biến thể → `archived` (BR-CAT-09); size/màu → `is_hidden` (BR-CAT-11); Tài khoản Staff → `status = DISABLED`.
- Xoá dữ liệu cá nhân = **ẩn danh** tại chỗ, không xoá dòng (CMP-05).

### 3.3. FK và `ON DELETE`

| Loại quan hệ                        | Hành vi                      | Ví dụ                                                                        |
| ----------------------------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| Dữ liệu tài chính / lịch sử         | `RESTRICT`                   | `orders.user_id`, `order_items.variant_id`, `payments.order_id`, `refunds.*` |
| Cây và danh mục                     | `RESTRICT` (ADR 0001)        | `products.category_id`, `categories.parent_id`                               |
| Con thuần tuý, vô nghĩa khi cha mất | `CASCADE`                    | `cart_items.cart_id`, `refresh_tokens.user_id`, `customer_addresses.user_id` |
| Bảng log tham chiếu mềm             | không FK, lưu `aggregate_id` | `outbox_events`, `audit_logs.entity_id`                                      |

PostgreSQL **không** tự tạo index cho FK. Mọi FK đều có index, riêng hoặc là cột dẫn đầu của một composite index.

### 3.4. Index và ràng buộc

- **Composite index cho listing**: đặt theo đúng cột filter + sort, ví dụ `orders(status, created_at DESC)`, `orders(user_id, created_at DESC)`, `products(category_id, status, created_at DESC)`.
- **Partial unique**: viết bằng migration SQL tay nếu Prisma đang dùng chưa hỗ trợ `where` (Preview `partialIndexes` từ v7.4.0). Danh sách ở mục 5.2.
- **CHECK** cho bất biến cục bộ một dòng (số lượng > 0, tồn kho ≥ 0, giá KM < giá bán…). Bất biến **liên dòng** nằm ở service trong transaction có khoá ([04-data-consistency.md](./04-data-consistency.md)).
- **Tìm kiếm tên không dấu** (BR-CAT-13): cột sinh `products.search_name` = `lower(unaccent(name))` + index `pg_trgm` GIN.

---

## 4. Chi tiết từng bảng

Ký hiệu: **PK**, **FK**, **UK** (unique), **NN** (not null), **IX** (index).

### 4.1. Identity

#### `users`

Một dòng cho mỗi Tài khoản: Khách hàng, Staff hoặc Admin (`business/02` §1). Mỗi email chỉ thuộc một Tài khoản.

| Cột                    | Kiểu                               | Ràng buộc         | Ghi chú                                                                                      |
| ---------------------- | ---------------------------------- | ----------------- | -------------------------------------------------------------------------------------------- |
| id                     | uuid                               | PK                |                                                                                              |
| role                   | enum `CUSTOMER`/`STAFF`/`ADMIN`    | NN                | ADR 0005. `GUEST` không có dòng                                                              |
| email                  | citext                             | UK, NN            | so khớp không phân biệt hoa thường (BR-ORD-08)                                               |
| email_verified_at      | timestamptz                        |                   |                                                                                              |
| password_hash          | text                               |                   | null khi chưa đặt mật khẩu/Google mới; Google cũ giữ theo 104 nếu không rõ nguồn gốc hash    |
| full_name              | text                               |                   | Khách hàng mới bắt buộc; Staff chưa đặt tên cho phép null (97)                               |
| phone                  | text                               |                   |                                                                                              |
| locale                 | enum `vi`/`en`                     | NN, default `vi`  | BR-NTF-02, US-505                                                                            |
| status                 | enum `PENDING`/`ACTIVE`/`DISABLED` | NN                | PENDING ở 96/104; Đã ẩn danh bổ sung bởi 36                                                  |
| session_version        | int                                | NN, default 0     | tăng khi vô hiệu hoá/đổi mật khẩu → mọi phiên mất hiệu lực ngay (`business/02` §4, ADR 0005) |
| marketing_opt_in       | boolean                            | NN, default false | CMP-03 (bằng chứng ở `consents`)                                                             |
| anonymized_at          | timestamptz                        |                   | CMP-05                                                                                       |
| created_at, updated_at | timestamptz                        | NN                |                                                                                              |

#### `user_auth_providers`

| Cột              | Kiểu          | Ràng buộc                  | Ghi chú          |
| ---------------- | ------------- | -------------------------- | ---------------- |
| id               | uuid          | PK                         |                  |
| user_id          | uuid          | FK → users CASCADE, NN, IX |                  |
| provider         | enum `google` | NN                         | US-502           |
| provider_subject | text          | NN                         | `sub` của Google |
| created_at       | timestamptz   | NN                         |                  |

UK `(provider, provider_subject)`. Tài khoản nội bộ không được liên kết Google (`business/02` §1).

#### `customer_addresses`

> Bảng do module `user-profile` sở hữu (CRUD `/me/addresses`, migration `20261122190000_customer_profile_addresses`).

| Cột                    | Kiểu        | Ràng buộc                  | Ghi chú                                 |
| ---------------------- | ----------- | -------------------------- | --------------------------------------- |
| id                     | uuid        | PK                         |                                         |
| user_id                | uuid        | FK → users CASCADE, NN, IX | US-504                                  |
| recipient_name, phone  | text        | NN                         |                                         |
| province_code          | text        | FK → provinces, NN         | BR-ORD-04 (2 cấp)                       |
| ward_code              | text        | FK → wards, NN             |                                         |
| street_address         | text        | NN                         |                                         |
| is_default             | boolean     | NN                         | partial UK `(user_id) WHERE is_default` |
| created_at, updated_at | timestamptz | NN                         |                                         |

#### `refresh_tokens`

Chỉ lưu **hash** token; `refresh_tokens` xoay vòng mỗi lần refresh. Hai bảng token email cũ được giữ trong PR trung gian, gỡ ở 103 sau khi chuyển hết producer/consumer (ADR 0026).

| Cột                 | Kiểu        | Ràng buộc                  | Ghi chú                                                                                 |
| ------------------- | ----------- | -------------------------- | --------------------------------------------------------------------------------------- |
| id                  | uuid        | PK                         |                                                                                         |
| user_id             | uuid        | FK → users CASCADE, NN, IX |                                                                                         |
| token_hash          | text        | UK, NN                     |                                                                                         |
| expires_at          | timestamptz | NN                         |                                                                                         |
| session_version     | int         | NN                         | _(chỉ `refresh_tokens`)_ khác `users.session_version` → token vô hiệu                   |
| revoked_at          | timestamptz |                            | thời điểm thu hồi refresh token                                                         |
| user_agent, ip_hmac | text        |                            | _(chỉ `refresh_tokens`)_ IP dạng HMAC ([05-auth-security.md](./05-auth-security.md) §8) |
| created_at          | timestamptz | NN                         |                                                                                         |

#### `auth_email_tokens`

Mô hình đích theo 96/97 và [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md), chưa có trong schema hiện tại.

| Cột                 | Kiểu                                            | Ràng buộc                  | Ghi chú                                            |
| ------------------- | ----------------------------------------------- | -------------------------- | -------------------------------------------------- |
| id                  | uuid                                            | PK                         |                                                    |
| user_id             | uuid                                            | FK → users CASCADE, NN, IX | Auth sở hữu                                        |
| type                | enum `activation`/`password_reset`/`invitation` | NN                         | Lời mời thêm ở 97                                  |
| token_hash          | text                                            | UK, NN                     | Không lưu token thô                                |
| expires_at          | timestamptz                                     | NN                         | Kích hoạt/Lời mời 24 giờ, reset 1 giờ              |
| used_at, revoked_at | timestamptz                                     |                            | Chưa dùng, chưa thu hồi và chưa hết hạn mới hợp lệ |
| created_at          | timestamptz                                     | NN                         |                                                    |

Phát hành/thay thế/dùng token khoá theo Tài khoản, kiểm lại điều kiện trong giao dịch; tối đa một token cùng loại còn dùng được, không dùng hai lần. Dùng token cùng giao dịch với đổi mật khẩu/trạng thái, đồng ý nếu thiếu và cấp phiên. Không áp job xoá reset/verification cũ cho lịch sử bảng này: 97 cần Lời mời mới nhất để suy ra trạng thái.

#### `guest_order_sessions`

Quyền thao tác 30 phút của Khách vãng lai với **một** đơn (`business/02` §2, ADR 0011). Thuộc `auth`; `ordering` tạo phiên qua interface của `auth`.

| Cột        | Kiểu                     | Ràng buộc                   | Ghi chú                                             |
| ---------- | ------------------------ | --------------------------- | --------------------------------------------------- |
| id         | uuid                     | PK                          |                                                     |
| order_id   | uuid                     | FK → orders CASCADE, NN, IX |                                                     |
| token_hash | text                     | UK, NN                      |                                                     |
| origin     | enum `checkout`/`lookup` | NN                          | tạo ngay sau đặt đơn hoặc sau tra cứu đúng (US-401) |
| expires_at | timestamptz              | NN                          | +30 phút                                            |
| created_at | timestamptz              | NN                          |                                                     |

#### `audit_logs`

Mọi thao tác ghi trên back-office (`business/02` §4). Chỉ thêm, không sửa. Thuộc module `admin-config` ([02-modules](./02-modules.md) §2); module khác (vd. `auth`) ghi qua service.

| Cột                    | Kiểu        | Ràng buộc               | Ghi chú                                            |
| ---------------------- | ----------- | ----------------------- | -------------------------------------------------- |
| id                     | uuid        | PK                      |                                                    |
| actor_user_id          | uuid        | FK → users RESTRICT, IX | null nếu là hệ thống                               |
| action                 | text        | NN                      | ví dụ `order.cancel`, `inventory.adjust`           |
| entity_type, entity_id | text, uuid  | NN                      | IX `(entity_type, entity_id)`, không FK            |
| before, after          | jsonb       |                         | giá trị trước/sau                                  |
| reason                 | text        |                         | bắt buộc với huỷ đơn của Staff, điều chỉnh tồn kho |
| request_id             | text        |                         | truy vết log                                       |
| created_at             | timestamptz | NN, IX                  |                                                    |

### 4.2. Catalog

#### `categories`

| Cột                    | Kiểu        | Ràng buộc                    | Ghi chú                      |
| ---------------------- | ----------- | ---------------------------- | ---------------------------- |
| id                     | uuid        | PK                           |                              |
| parent_id              | uuid        | FK → categories RESTRICT, IX | cây nhiều cấp; ADR 0001      |
| name                   | text        | NN                           | chỉ tiếng Việt (BR-CAT-10)   |
| slug                   | text        | UK, NN                       | ổn định sau tạo, chung vi/en |
| sort_order             | int         | NN                           |                              |
| is_visible             | boolean     | NN                           |                              |
| created_at, updated_at | timestamptz | NN                           |                              |

Bổ sung additive trong migration `20261119000000_category_content`:

| Cột                                       | Kiểu                                           | Ý nghĩa                                                                  |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| name_en                                   | varchar(150), nullable                         | Tên Anh; `name` vẫn là tên Việt                                          |
| translation_status                        | CategoryTranslationStatus, NN, default PENDING | PENDING / TRANSLATED / MANUAL / REVIEW / FAILED                          |
| translation_version                       | int, NN, default 0                             | Tăng khi đổi nguồn/override/retry để hủy kết quả cũ                      |
| translation_lease_until                   | timestamptz(6), nullable                       | Worker claim có hạn; index (translation_status, translation_lease_until) |
| thumbnail_storage_key, banner_storage_key | text, nullable                                 | Hai ảnh độc lập; URL dựng từ storage adapter                             |

Migration `20261119100000_category_locale_translations` thêm `categories.source_version` (int, NN, default 0), tăng khi tên Việt đổi. Các cột legacy `name_en` và `translation_*` vẫn giữ để migration additive, nhưng BE mới không đọc/ghi chúng. API legacy projection đọc từ dòng `en` của bảng dưới.

#### `category_translations`

| Cột                    | Kiểu / ràng buộc                                    | Ý nghĩa                                           |
| ---------------------- | --------------------------------------------------- | ------------------------------------------------- |
| category_id, locale    | uuid FK → categories CASCADE + varchar(35), PK ghép | Một bản dịch mỗi category + locale; hiện tạo `en` |
| name                   | varchar(150), nullable                              | Tên dịch hoặc bản sửa tay; null fallback Việt     |
| status                 | CategoryTranslationStatus, NN, default PENDING      | PENDING / TRANSLATED / MANUAL / REVIEW / FAILED   |
| source_version         | int, NN, default 0                                  | Version nguồn dùng để bảo vệ kết quả              |
| revision               | int, NN, default 0                                  | Tăng khi rename/manual/retry để hủy kết quả cũ    |
| lease_until            | timestamptz(6), nullable                            | Lease từng bản dịch, reset khi đổi revision       |
| created_at, updated_at | timestamptz(6), NN                                  | Giữ timestamps cũ khi migrate                     |

Index worker `(locale, status, lease_until, created_at, category_id)`. Bảng bản dịch là hàng đợi bền vững; migration chuyển mọi dòng Anh hiện có (kể cả null, MANUAL, REVIEW, FAILED), giữ tên/trạng thái/revision cũ và bỏ lease cũ. Không cần bảng job riêng. Phải dừng BE/worker cũ trước migration; không chạy song song writer cũ/mới.

Chống vòng lặp cây (A là cha của B là cha của A) ở service, với transaction advisory lock chung khi move để hai request đối nghịch không cùng vượt kiểm tra.

#### `products`

| Cột                    | Kiểu                             | Ràng buộc                    | Ghi chú                       |
| ---------------------- | -------------------------------- | ---------------------------- | ----------------------------- |
| id                     | uuid                             | PK                           |                               |
| category_id            | uuid                             | FK → categories RESTRICT, NN |                               |
| name                   | text                             | NN                           | BR-CAT-10                     |
| search_name            | text                             | generated, IX GIN trgm       | bỏ dấu, lowercase (BR-CAT-13) |
| slug                   | text                             | UK, NN                       |                               |
| description            | text                             |                              |                               |
| weight_grams           | int                              | NN, CHECK > 0                | BR-CAT-06                     |
| status                 | enum `draft`/`active`/`archived` | NN                           | BR-CAT-07, BR-CAT-09          |
| published_at           | timestamptz                      |                              | sắp xếp "mới nhất"            |
| created_at, updated_at | timestamptz                      | NN                           |                               |

IX `(category_id, status, published_at DESC)`.

#### `sizes`, `colors`

Danh sách dùng chung do Admin quản lý (BR-CAT-11, US-805).

| Cột        | Kiểu    | Ràng buộc | Ghi chú                                                |
| ---------- | ------- | --------- | ------------------------------------------------------ |
| id         | uuid    | PK        |                                                        |
| code       | text    | UK, NN    | lọc storefront theo mã; size có `FREESIZE` (BR-CAT-02) |
| name       | text    | NN        |                                                        |
| hex        | char(7) | NN        | _(chỉ `colors`)_                                       |
| sort_order | int     | NN        | _(chỉ `sizes`)_                                        |
| is_hidden  | boolean | NN        | đã có Biến thể dùng thì chỉ ẩn                         |

#### `product_variants`

| Cột                    | Kiểu                     | Ràng buộc                    | Ghi chú                                |
| ---------------------- | ------------------------ | ---------------------------- | -------------------------------------- |
| id                     | uuid                     | PK                           |                                        |
| product_id             | uuid                     | FK → products RESTRICT, NN   |                                        |
| size_id                | uuid                     | FK → sizes RESTRICT, NN      |                                        |
| color_id               | uuid                     | FK → colors RESTRICT, NN     |                                        |
| sku                    | text                     | UK, NN, CHECK `^[A-Z0-9-]+$` | BR-CAT-03; không đổi sau khi đã có đơn |
| price                  | bigint                   | NN, CHECK > 0                | Giá bán, BR-CAT-04                     |
| status                 | enum `active`/`archived` | NN                           |                                        |
| created_at, updated_at | timestamptz              | NN                           |                                        |

UK `(product_id, size_id, color_id)` (BR-CAT-02).

#### `product_images`

| Cột         | Kiểu    | Ràng buộc                 | Ghi chú                                              |
| ----------- | ------- | ------------------------- | ---------------------------------------------------- |
| id          | uuid    | PK                        |                                                      |
| product_id  | uuid    | FK → products CASCADE, NN |                                                      |
| color_id    | uuid    | FK → colors RESTRICT, NN  | ảnh theo màu (BR-CAT-05)                             |
| storage_key | text    | NN                        | key object storage, không lưu URL tuyệt đối          |
| sort_order  | int     | NN                        |                                                      |
| is_primary  | boolean | NN                        | partial UK `(product_id, color_id) WHERE is_primary` |

IX `(product_id, color_id, sort_order)`.

#### `product_sales_stats`

Số liệu "bán chạy" cập nhật mỗi đêm (BR-CAT-12).

| Cột          | Kiểu        | Ràng buộc                 | Ghi chú |
| ------------ | ----------- | ------------------------- | ------- |
| product_id   | uuid        | PK, FK → products CASCADE |         |
| sold_qty_30d | int         | NN                        |         |
| computed_at  | timestamptz | NN                        |         |

### 4.3. Pricing-promotions

#### `sale_prices`

| Cột                | Kiểu        | Ràng buộc                          | Ghi chú                                             |
| ------------------ | ----------- | ---------------------------------- | --------------------------------------------------- |
| id                 | uuid        | PK                                 |                                                     |
| variant_id         | uuid        | FK → product_variants RESTRICT, NN |                                                     |
| price              | bigint      | NN, CHECK > 0                      | < Giá bán (BR-PRC-01, BR-PRC-05) kiểm tra ở service |
| starts_at, ends_at | timestamptz | NN, CHECK ends_at > starts_at      |                                                     |
| created_by         | uuid        | FK → users                         |                                                     |

Tối đa một Giá khuyến mãi hiệu lực mỗi thời điểm (BR-PRC-02): exclusion constraint `EXCLUDE USING gist (variant_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` (extension `btree_gist`).

#### `vouchers`

| Cột                    | Kiểu                   | Ràng buộc                            | Ghi chú                                                               |
| ---------------------- | ---------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| id                     | uuid                   | PK                                   |                                                                       |
| code                   | varchar(32)            | UK, NN, CHECK = upper(code)          | BR-VCH-09; không đổi sau khi tạo (BR-VCH-11)                          |
| type                   | enum `PERCENT`/`FIXED` | NN                                   | BR-VCH-03                                                             |
| value                  | bigint                 | NN, CHECK > 0 và ≤ 100 khi `PERCENT` | % hoặc số tiền                                                        |
| max_discount           | bigint                 | CHECK null hoặc (`PERCENT` và > 0)   | chỉ `PERCENT`                                                         |
| min_subtotal           | bigint                 | NN, default 0, CHECK ≥ 0             | BR-VCH-04                                                             |
| total_limit            | int                    | CHECK null hoặc > 0                  | null = không giới hạn                                                 |
| per_buyer_limit        | int                    | CHECK null hoặc > 0                  | BR-VCH-07                                                             |
| used_count             | int                    | NN, default 0, CHECK ≥ 0             | đếm có khoá dòng ([04-data-consistency.md](./04-data-consistency.md)) |
| starts_at, ends_at     | timestamptz            | NN, CHECK ends_at > starts_at        |                                                                       |
| is_active              | boolean                | NN, default true                     |                                                                       |
| created_by             | uuid                   | FK → users RESTRICT, NN              |                                                                       |
| created_at, updated_at | timestamptz            | NN                                   |                                                                       |

#### `voucher_usages`

| Cột             | Kiểu        | Ràng buộc                    | Ghi chú                                                                                                                               |
| --------------- | ----------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| id              | uuid        | PK                           |                                                                                                                                       |
| voucher_id      | uuid        | FK → vouchers RESTRICT, NN   |                                                                                                                                       |
| order_id        | uuid        | FK → orders RESTRICT, UK, NN | tối đa một Voucher mỗi đơn (BR-VCH-01)                                                                                                |
| user_id         | uuid        | FK → users, IX               |                                                                                                                                       |
| phone           | text        | NN, IX                       | SĐT đã chuẩn hoá **lúc đặt**; đếm theo Tài khoản **hoặc** SĐT (BR-VCH-07); không đổi khi Staff sửa `orders.contact_phone` (BR-ORD-10) |
| discount_amount | bigint      | NN                           |                                                                                                                                       |
| released_at     | timestamptz |                              | trả lượt khi huỷ trước Đang giao (BR-VCH-08)                                                                                          |
| created_at      | timestamptz | NN                           |                                                                                                                                       |

IX `(voucher_id, user_id) WHERE released_at IS NULL`, `(voucher_id, phone) WHERE released_at IS NULL`.

### 4.4. Cart

#### `carts`

| Cột                    | Kiểu                                           | Ràng buộc          | Ghi chú                                       |
| ---------------------- | ---------------------------------------------- | ------------------ | --------------------------------------------- |
| id                     | uuid                                           | PK                 |                                               |
| user_id                | uuid                                           | FK → users CASCADE | null với Khách vãng lai (BR-CRT-01, ADR 0011) |
| guest_token_hash       | text                                           | UK                 | cookie Khách vãng lai                         |
| status                 | enum `active`/`merged`/`checked_out`/`expired` | NN                 |                                               |
| last_activity_at       | timestamptz                                    | NN, IX             | hết hạn 30 ngày (BR-CRT-02)                   |
| created_at, updated_at | timestamptz                                    | NN                 |                                               |

CHECK `(user_id IS NOT NULL) <> (guest_token_hash IS NOT NULL)`. Partial UK `(user_id) WHERE status = 'active'`. Khoá dòng khi checkout và gộp giỏ (ADR 0009).

#### `cart_items`

| Cột                    | Kiểu        | Ràng buộc                          | Ghi chú                                                                           |
| ---------------------- | ----------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| id                     | uuid        | PK                                 |                                                                                   |
| cart_id                | uuid        | FK → carts CASCADE, NN             |                                                                                   |
| variant_id             | uuid        | FK → product_variants RESTRICT, NN |                                                                                   |
| quantity               | int         | NN, CHECK 1..10                    | BR-CRT-05                                                                         |
| price_seen             | bigint      | NN                                 | Giá áp dụng lúc thêm, chỉ để báo giá đổi (BR-CRT-04); **không** dùng để tính tiền |
| created_at, updated_at | timestamptz | NN                                 |                                                                                   |

UK `(cart_id, variant_id)`.

### 4.5. Inventory

#### `warehouses`

MVP có một Kho (BR-INV-01).

| Cột         | Kiểu | Ràng buộc | Ghi chú              |
| ----------- | ---- | --------- | -------------------- |
| id          | uuid | PK        |                      |
| code        | text | UK, NN    |                      |
| name        | text | NN        |                      |
| ghn_shop_id | text |           | dùng khi tạo Vận đơn |

#### `inventory_levels`

| Cột          | Kiểu        | Ràng buộc                          | Ghi chú                                                                   |
| ------------ | ----------- | ---------------------------------- | ------------------------------------------------------------------------- |
| id           | uuid        | PK                                 |                                                                           |
| variant_id   | uuid        | FK → product_variants RESTRICT, NN |                                                                           |
| warehouse_id | uuid        | FK → warehouses RESTRICT, NN       |                                                                           |
| on_hand      | int         | NN, CHECK ≥ 0                      | Tồn kho (đã trừ hàng đã bán, ADR 0010)                                    |
| reserved     | int         | NN, CHECK ≥ 0                      | tổng Giữ hàng còn hiệu lực (bộ đếm, đồng bộ với `inventory_reservations`) |
| updated_at   | timestamptz | NN                                 |                                                                           |

UK `(variant_id, warehouse_id)`. CHECK `reserved <= on_hand` → Số lượng bán được = `on_hand − reserved` ≥ 0 (BR-INV-02).

#### `inventory_reservations`

Giữ hàng 15 phút của đơn online (BR-INV-05, ADR 0003).

| Cột          | Kiểu                                           | Ràng buộc                 | Ghi chú                       |
| ------------ | ---------------------------------------------- | ------------------------- | ----------------------------- |
| id           | uuid                                           | PK                        |                               |
| order_id     | uuid                                           | FK → orders RESTRICT, NN  |                               |
| variant_id   | uuid                                           | FK → product_variants, NN |                               |
| warehouse_id | uuid                                           | FK → warehouses, NN       |                               |
| quantity     | int                                            | NN, CHECK > 0             |                               |
| status       | enum `active`/`converted`/`released`/`expired` | NN                        |                               |
| expires_at   | timestamptz                                    | NN                        | = thời điểm đặt đơn + 15 phút |
| resolved_at  | timestamptz                                    |                           |                               |

Partial UK `(order_id, variant_id) WHERE status = 'active'`. IX `(status, expires_at)` cho job hết hạn.

#### `awaiting_dispatch_items`

Hàng chờ xuất theo Mã đơn (BR-INV-10, ADR 0010).

| Cột          | Kiểu        | Ràng buộc                 | Ghi chú |
| ------------ | ----------- | ------------------------- | ------- |
| id           | uuid        | PK                        |         |
| order_id     | uuid        | FK → orders RESTRICT, NN  |         |
| variant_id   | uuid        | FK → product_variants, NN |         |
| warehouse_id | uuid        | FK → warehouses, NN       |         |
| quantity     | int         | NN, CHECK > 0             |         |
| created_at   | timestamptz | NN                        |         |

UK `(order_id, variant_id)`. Dòng bị **xoá** khi Vận đơn tạo xong (T10) hoặc trả về Tồn kho khi huỷ (BR-INV-07). Hàng trên kệ = `on_hand` + tổng dòng ở đây.

#### `inventory_movements`

Sổ biến động, chỉ thêm không sửa (BR-INV-09).

| Cột                | Kiểu                                                                                                  | Ràng buộc                          | Ghi chú                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| id                 | uuid                                                                                                  | PK                                 |                                                                                                   |
| inventory_level_id | uuid                                                                                                  | FK → inventory_levels RESTRICT, NN |                                                                                                   |
| type               | enum `receipt`/`adjustment`/`stock_count`/`sale`/`cancel_restock`/`return_restock`/`return_to_sender` | NN                                 | `return_to_sender`: hàng Hoàn hàng (T12) GHN trả về được nhập lại; `return_restock`: hàng Đổi trả |
| quantity_delta     | int                                                                                                   | NN, CHECK ≠ 0                      |                                                                                                   |
| order_id           | uuid                                                                                                  | FK → orders                        |                                                                                                   |
| return_id          | uuid                                                                                                  | FK → returns                       |                                                                                                   |
| reason             | text                                                                                                  |                                    | bắt buộc với điều chỉnh thủ công (`business/02` §4)                                               |
| actor_user_id      | uuid                                                                                                  | FK → users                         |                                                                                                   |
| created_at         | timestamptz                                                                                           | NN                                 |                                                                                                   |

IX `(inventory_level_id, created_at DESC)`.

#### `stock_counts`

Kiểm kê (BR-INV-12, US-703).

| Cột                | Kiểu        | Ràng buộc                          | Ghi chú                              |
| ------------------ | ----------- | ---------------------------------- | ------------------------------------ |
| id                 | uuid        | PK                                 |                                      |
| inventory_level_id | uuid        | FK → inventory_levels RESTRICT, NN |                                      |
| counted_qty        | int         | NN, CHECK ≥ 0                      |                                      |
| expected_qty       | int         | NN                                 | Tồn kho + Hàng chờ xuất lúc xác nhận |
| difference         | int         | NN                                 |                                      |
| movement_id        | uuid        | FK → inventory_movements           |                                      |
| actor_user_id      | uuid        | FK → users, NN                     |                                      |
| confirmed_at       | timestamptz | NN                                 |                                      |

### 4.6. Ordering

#### `checkout_quotes`

Tính thử có hạn (BR-ORD-07, ADR 0013). Không Giữ hàng.

| Cột                                            | Kiểu        | Ràng buộc              | Ghi chú                              |
| ---------------------------------------------- | ----------- | ---------------------- | ------------------------------------ |
| id                                             | uuid        | PK                     |                                      |
| cart_id                                        | uuid        | FK → carts CASCADE, NN |                                      |
| lines                                          | jsonb       | NN                     | snapshot dòng, giá, Voucher phân bổ  |
| subtotal, discount_amount, shipping_fee, total | bigint      | NN                     |                                      |
| voucher_code                                   | text        |                        |                                      |
| shipping_fee_fallback                          | boolean     | NN                     | BR-SHP-02                            |
| fingerprint                                    | text        | NN                     | hash nội dung để so khớp khi đặt đơn |
| expires_at                                     | timestamptz | NN                     |                                      |
| created_at                                     | timestamptz | NN                     |                                      |

Source checkout hiện tại (task 28) nhận dòng hàng trực tiếp nên thay `cart_id` bằng `input` JSONB đã chuẩn hoá; `lines` lưu snapshot đủ để so sánh giá, tồn kho và Voucher. Khi task 26 hoàn tất, cart sẽ trở thành nguồn `input`, không làm quote giữ hàng.

#### `orders`

| Cột                                                               | Kiểu                                                                                                                      | Ràng buộc                  | Ghi chú                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------- |
| id                                                                | uuid                                                                                                                      | PK                         |                                                     |
| code                                                              | text                                                                                                                      | UK, NN                     | `FS<YYMM>-XXXXXX` ngẫu nhiên (BR-ORD-03)            |
| user_id                                                           | uuid                                                                                                                      | FK → users RESTRICT, IX    | null với Khách vãng lai; gắn sau theo BR-ORD-08     |
| quote_id                                                          | uuid                                                                                                                      | FK → checkout_quotes, UK   |                                                     |
| status                                                            | enum `PENDING_PAYMENT`/`PLACED`/`CONFIRMED`/`PACKING`/`SHIPPING`/`DELIVERED`/`COMPLETED`/`CANCELLED`/`RETURNED_TO_SENDER` | NN                         | `business/05` §1                                    |
| payment_method                                                    | enum `cod`/`online`                                                                                                       | NN                         | BR-PAY-01                                           |
| contact_name, contact_phone                                       | text                                                                                                                      | NN                         | IX `contact_phone` (tra cứu US-401)                 |
| contact_email                                                     | citext                                                                                                                    | IX                         | tuỳ chọn với Khách vãng lai                         |
| locale                                                            | enum `vi`/`en`                                                                                                            | NN                         | BR-NTF-02                                           |
| shipping_province_code, shipping_ward_code                        | text                                                                                                                      | FK → provinces / wards, NN | BR-ORD-04                                           |
| shipping_street, shipping_recipient, shipping_phone               | text                                                                                                                      | NN                         | snapshot, không tham chiếu sổ địa chỉ               |
| subtotal                                                          | bigint                                                                                                                    | NN                         |                                                     |
| discount_amount                                                   | bigint                                                                                                                    | NN, default 0              |                                                     |
| shipping_fee                                                      | bigint                                                                                                                    | NN                         | 0 nếu miễn phí ship (BR-SHP-03)                     |
| total                                                             | bigint                                                                                                                    | NN, CHECK > 0              | BR-ORD-01, BR-ORD-09                                |
| total_weight_grams                                                | int                                                                                                                       | NN                         |                                                     |
| invoice_info                                                      | jsonb                                                                                                                     |                            | tên công ty, MST, địa chỉ, email (`business/06` §3) |
| placed_at, confirmed_at, delivered_at, completed_at, cancelled_at | timestamptz                                                                                                               |                            |                                                     |
| cancel_reason                                                     | text                                                                                                                      |                            | bắt buộc nếu Staff huỷ                              |
| cancelled_by                                                      | enum `buyer`/`staff`/`system`                                                                                             |                            |                                                     |
| anonymized_at                                                     | timestamptz                                                                                                               |                            | CMP-05                                              |
| created_at, updated_at                                            | timestamptz                                                                                                               | NN                         |                                                     |

CHECK `total = subtotal - discount_amount + shipping_fee`. IX `(status, created_at DESC)`, `(user_id, created_at DESC)`, `(status, delivered_at)` cho job T13, `(status, created_at) WHERE status = 'PENDING_PAYMENT'` cho job T4.

Sửa thông tin giao hàng (BR-ORD-10): Staff sửa được `contact_name`, `contact_phone`, `shipping_recipient`, `shipping_phone`, `shipping_street` trước Bàn giao; `shipping_province_code`, `shipping_ward_code`, Dòng đơn hàng và tiền không đổi. Không có cột lịch sử riêng: mỗi lần sửa ghi một dòng `audit_logs` (`action = order.contact-update`, `before`/`after` chỉ gồm trường đổi). `contact_phone` luôn là số hiện tại: tra cứu của Khách vãng lai dùng nó, còn lượt dùng Voucher đếm theo `voucher_usages.phone` chụp lúc đặt (BR-VCH-07).

Lịch sử Hoàn hàng COD (BR-ORD-11): chi tiết đơn back-office đếm `COUNT(*) FROM orders WHERE contact_phone = $phone AND status = 'RETURNED_TO_SENDER' AND id <> $orderId`, theo số liên hệ hiện tại của các đơn. Partial IX `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'` cho phép đếm này.

#### `order_items`

Bản chụp lúc đặt (BR-ORD-02, ADR 0012).

| Cột                                      | Kiểu   | Ràng buộc                          | Ghi chú                         |
| ---------------------------------------- | ------ | ---------------------------------- | ------------------------------- |
| id                                       | uuid   | PK                                 |                                 |
| order_id                                 | uuid   | FK → orders RESTRICT, NN           |                                 |
| variant_id                               | uuid   | FK → product_variants RESTRICT, NN |                                 |
| product_name, sku, size_name, color_name | text   | NN                                 | snapshot                        |
| list_price                               | bigint | NN                                 | Giá bán lúc đặt                 |
| unit_price                               | bigint | NN                                 | Giá áp dụng lúc đặt (BR-PRC-03) |
| quantity                                 | int    | NN, CHECK > 0                      |                                 |
| line_total                               | bigint | NN                                 | `unit_price × quantity`         |
| voucher_discount                         | bigint | NN, CHECK 0..line_total            | phân bổ một lần (BR-ORD-02)     |

UK `(order_id, variant_id)`. Mức giảm KM (BR-PRC-04) tính từ `list_price` và `unit_price`, không lưu số đã làm tròn.

#### `order_status_history`

| Cột                    | Kiểu                          | Ràng buộc                    | Ghi chú                      |
| ---------------------- | ----------------------------- | ---------------------------- | ---------------------------- |
| id                     | uuid                          | PK                           |                              |
| order_id               | uuid                          | FK → orders RESTRICT, NN, IX |                              |
| from_status, to_status | enum trạng thái Đơn           | to NN                        |                              |
| transition             | text                          | NN                           | mã T1–T14 (`business/05` §3) |
| actor_type             | enum `buyer`/`staff`/`system` | NN                           |                              |
| actor_user_id          | uuid                          | FK → users                   |                              |
| reason                 | text                          |                              |                              |
| created_at             | timestamptz                   | NN                           |                              |

#### `order_flags`

Cờ cần xử lý cho Staff.

| Cột         | Kiểu                                                                                                                | Ràng buộc                | Ghi chú                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| id          | uuid                                                                                                                | PK                       |                                                       |
| order_id    | uuid                                                                                                                | FK → orders RESTRICT, NN |                                                       |
| type        | enum `shipping_fee_fallback`/`amount_mismatch`/`unexpected_payment`/`shipment_creation_failed`/`shipment_exception` | NN                       | BR-SHP-02, BR-PAY-04, BR-PAY-05, BR-SHP-05, BR-SHP-08 |
| details     | jsonb                                                                                                               |                          |                                                       |
| resolved_at | timestamptz                                                                                                         |                          |                                                       |
| resolved_by | uuid                                                                                                                | FK → users               |                                                       |
| created_at  | timestamptz                                                                                                         | NN                       |                                                       |

Partial IX `(created_at) WHERE resolved_at IS NULL` cho danh sách cần xử lý.

### 4.7. Payments

#### `payments`

Một dòng cho **mỗi lần thử** thanh toán online (ADR 0004): một đơn có nhiều dòng (thử lại, đổi Cổng — BR-PAY-01).

| Cột                    | Kiểu                                          | Ràng buộc                    | Ghi chú                              |
| ---------------------- | --------------------------------------------- | ---------------------------- | ------------------------------------ |
| id                     | uuid                                          | PK                           |                                      |
| order_id               | uuid                                          | FK → orders RESTRICT, NN, IX |                                      |
| gateway                | enum `vnpay`/`momo`                           | NN                           | BR-PAY-01                            |
| gateway_txn_ref        | varchar(100)                                  | UK, NN                       | mã gửi Cổng (`<mã đơn>-<6 ký tự>`)   |
| gateway_txn_id         | text                                          |                              | mã giao dịch Cổng trả về             |
| amount_requested       | bigint                                        | NN, CHECK > 0                |                                      |
| amount_captured        | bigint                                        | CHECK >= 0                   | BR-PAY-04                            |
| status                 | enum `pending`/`succeeded`/`failed`/`expired` | NN                           |                                      |
| payment_url            | text                                          |                              | link Cổng trả, retry dùng lại        |
| payment_url_expires_at | timestamptz                                   | NN                           | phút thứ 10 (BR-INV-05)              |
| confirmed_via          | enum `ipn`/`reconciliation`                   |                              | không bao giờ Return URL (BR-PAY-02) |
| succeeded_at           | timestamptz                                   |                              |                                      |
| last_reconciled_at     | timestamptz                                   |                              | lần Đối soát gần nhất                |
| created_at, updated_at | timestamptz                                   | NN                           |                                      |

IX `(order_id, created_at DESC)` cho lần thử mới nhất của đơn; IX `(status, last_reconciled_at, created_at)` cho job Đối soát 5 phút. Tối đa một dòng `succeeded` được dùng để đưa đơn vào `PLACED`; mọi khoản thu thành công khác của cùng đơn đều sinh yêu cầu Hoàn tiền (BR-PAY-05, kiểm tra ở service).

#### `payment_notifications`

| Cột          | Kiểu                | Ràng buộc                        | Ghi chú                                                                        |
| ------------ | ------------------- | -------------------------------- | ------------------------------------------------------------------------------ |
| id           | uuid                | PK                               |                                                                                |
| payment_id   | uuid                | FK → payments RESTRICT           | null nếu không khớp được                                                       |
| gateway      | enum `vnpay`/`momo` | NN                               |                                                                                |
| dedup_key    | text                | NN                               | UK `(gateway, dedup_key)` → xử lý một lần (BR-PAY-03)                          |
| raw_payload  | jsonb               | NN                               | chỉ lưu thông báo đã xác minh chữ ký; thời hạn lưu chờ chốt (`business/06` §5) |
| processed_at | timestamptz         | IX `(processed_at, received_at)` | đã áp dụng xong; trùng khoá mà chưa có thì xử lý lại                           |
| received_at  | timestamptz         | NN                               |                                                                                |

#### `cod_collections`

Khoản thu COD (`business/05` T2, T7, T11).

| Cột          | Kiểu                                   | Ràng buộc                    | Ghi chú                     |
| ------------ | -------------------------------------- | ---------------------------- | --------------------------- |
| id           | uuid                                   | PK                           |                             |
| order_id     | uuid                                   | FK → orders RESTRICT, UK, NN |                             |
| amount       | bigint                                 | NN                           | = Tổng tiền đơn (BR-SHP-07) |
| status       | enum `pending`/`collected`/`cancelled` | NN                           |                             |
| collected_at | timestamptz                            |                              |                             |

### 4.8. Refunds-returns

#### `refunds`

ADR 0006. Gắn với đúng **một** nguồn tiền đã nhận (BR-REF-01).

| Cột                     | Kiểu                                                                                                 | Ràng buộc                     | Ghi chú                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------- |
| id                      | uuid                                                                                                 | PK                            |                                                                                                    |
| order_id                | uuid                                                                                                 | FK → orders RESTRICT, NN, IX  |                                                                                                    |
| payment_id              | uuid                                                                                                 | FK → payments RESTRICT        | đơn online                                                                                         |
| cod_collection_id       | uuid                                                                                                 | FK → cod_collections RESTRICT | đơn COD Đổi trả (BR-REF-04)                                                                        |
| return_id               | uuid                                                                                                 | FK → returns RESTRICT         |                                                                                                    |
| reason                  | enum `order_cancelled`/`returned_to_sender`/`return_accepted`/`amount_mismatch`/`unexpected_payment` | NN                            | BR-REF-02                                                                                          |
| amount                  | bigint                                                                                               | NN, CHECK > 0                 | BR-REF-05, BR-RET-07                                                                               |
| status                  | enum `requested`/`refunded`                                                                          | NN                            |                                                                                                    |
| gateway_refund_ref      | text                                                                                                 |                               | mã hoàn của cổng, bắt buộc khi `refunded` và có `payment_id` (BR-REF-03)                           |
| bank_transfer_ref       | text                                                                                                 |                               | mã giao dịch chuyển khoản, bắt buộc khi `refunded` và có `cod_collection_id` (BR-REF-04, ADR 0018) |
| receiving_account_last4 | char(4)                                                                                              | CHECK `~ '^[0-9]{4}$'`        | 4 số cuối tài khoản nhận; cùng điều kiện với `bank_transfer_ref` (BR-REF-04)                       |
| recorded_by             | uuid                                                                                                 | FK → users                    |                                                                                                    |
| refunded_at             | timestamptz                                                                                          |                               |                                                                                                    |
| created_at              | timestamptz                                                                                          | NN                            |                                                                                                    |

CHECK đúng một trong `payment_id`/`cod_collection_id`. CHECK khi `status = 'refunded'`: có `payment_id` thì `gateway_refund_ref` NN; có `cod_collection_id` thì `bank_transfer_ref` và `receiving_account_last4` NN. **Không có cột số tài khoản ngân hàng đầy đủ** và không lưu tên chủ tài khoản (ADR 0018). UK `(payment_id, reason, return_id)` (NULLS NOT DISTINCT) → một thao tác một yêu cầu (BR-REF-06); đơn COD dùng UK `(cod_collection_id, reason, return_id)` (NULLS NOT DISTINCT) tương tự. Tổng ≤ số thực nhận: kiểm tra ở service ([04-data-consistency.md](./04-data-consistency.md)).

#### `returns`

Đổi trả do Staff ghi nhận (BR-RET-04).

| Cột                                 | Kiểu                                             | Ràng buộc                    | Ghi chú                                                                                                                   |
| ----------------------------------- | ------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| id                                  | uuid                                             | PK                           |                                                                                                                           |
| order_id                            | uuid                                             | FK → orders RESTRICT, NN, IX |                                                                                                                           |
| status                              | enum `recorded`/`received`/`accepted`/`rejected` | NN                           | business/05 §4.4, BR-RET-08; "Đã hoàn tiền" suy ra từ `refunds`                                                           |
| requested_at                        | timestamptz                                      | NN, default `now()`          | lúc Staff ghi nhận, server đặt, không nhận từ request (không ghi lùi); trong 7×24h từ `delivered_at` (BR-RET-01)          |
| channel                             | enum `hotline`/`zalo`                            | NN                           |                                                                                                                           |
| reason                              | enum `defective`/`wrong_item`/`changed_mind`     | NN                           | Lý do Đổi trả (BR-RET-10); sửa được khi `recorded`/`received`, mỗi lần sửa một dòng `audit_logs` (`return.reason-update`) |
| notes                               | text                                             |                              | gửi lại hàng không chấp nhận (BR-RET-09); ghi chú phí ship gửi trả cửa hàng hoàn ngoài hệ thống (BR-RET-06)               |
| created_by, received_by, decided_by | uuid                                             | FK → users                   |                                                                                                                           |
| received_at, decided_at             | timestamptz                                      |                              |                                                                                                                           |

Bỏ cột `return_shipping_paid_by`: ai chịu phí ship gửi trả suy ra hoàn toàn từ `reason` (`defective`/`wrong_item` → cửa hàng, `changed_mind` → Người mua, BR-RET-06), và phí này xử lý ngoài hệ thống, không cộng vào Hoàn tiền. Lưu cả hai sẽ có hai nguồn sự thật có thể lệch nhau khi Staff sửa lý do.

Điều kiện dòng (BR-RET-03, BR-PRC-04): dòng có Giá khuyến mãi giảm trên 50%, tức `(list_price − unit_price) × 2 > list_price` trên `order_items` (số nguyên, không làm tròn), không được chọn khi `reason = 'changed_mind'`. Kiểm khi tạo yêu cầu và khi sửa lý do sang `changed_mind`: yêu cầu có dòng như vậy thì từ chối (409), không đổi gì.

Partial IX `(order_id) WHERE status IN ('recorded','received')` cho guard T13. Đổi trả **đang mở** còn gồm `accepted` có `refunds` `requested` gắn `return_id` (tra qua `refunds`).

#### `return_items`

| Cột               | Kiểu    | Ràng buộc                     | Ghi chú                                            |
| ----------------- | ------- | ----------------------------- | -------------------------------------------------- |
| id                | uuid    | PK                            |                                                    |
| return_id         | uuid    | FK → returns CASCADE, NN      |                                                    |
| order_item_id     | uuid    | FK → order_items RESTRICT, NN |                                                    |
| quantity_returned | int     | NN, CHECK > 0                 |                                                    |
| quantity_accepted | int     | CHECK 0..quantity_returned    | BR-RET-08                                          |
| restock           | boolean |                               | hàng lỗi = false (BR-INV-08)                       |
| refund_amount     | bigint  |                               | số hoàn của dòng trong lần Đổi trả này (BR-RET-07) |

UK `(return_id, order_item_id)`. Tổng `quantity_accepted` qua mọi lần Đổi trả ≤ `order_items.quantity` (service).

### 4.9. Fulfillment

#### `provinces`, `wards`

Đơn vị hành chính 2 cấp sau 07/2025 (BR-ORD-04).

| Cột           | Kiểu    | Ràng buộc              | Ghi chú         |
| ------------- | ------- | ---------------------- | --------------- |
| code          | text    | PK                     | mã hành chính   |
| province_code | text    | FK → provinces, NN, IX | _(chỉ `wards`)_ |
| name          | text    | NN                     |                 |
| is_active     | boolean | NN                     |                 |

#### `ghn_ward_mappings`

US-1004, [06-integrations.md](./06-integrations.md) §4.2. Bỏ bảng này nếu GHN nhận địa chỉ 2 cấp.

| Cột                              | Kiểu        | Ràng buộc      | Ghi chú |
| -------------------------------- | ----------- | -------------- | ------- |
| ward_code                        | text        | PK, FK → wards |         |
| ghn_province_id, ghn_district_id | int         | NN             |         |
| ghn_ward_code                    | text        | NN             |         |
| verified_by                      | uuid        | FK → users     |         |
| updated_at                       | timestamptz | NN             |         |

#### `shipments`

| Cột                    | Kiểu                                                                                                                                            | Ràng buộc                    | Ghi chú                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------- |
| id                     | uuid                                                                                                                                            | PK                           |                                                                                                    |
| order_id               | uuid                                                                                                                                            | FK → orders RESTRICT, UK, NN | bàn giao lại dùng lại Vận đơn (BR-SHP-05)                                                          |
| ghn_order_code         | text                                                                                                                                            | UK                           | null tới khi GHN tạo xong                                                                          |
| status                 | enum `creating`/`creation_unknown`/`created`/`creation_failed`/`picked`/`delivering`/`delivered`/`returning`/`returned`/`exception`/`cancelled` | NN                           | `creation_unknown`: gọi GHN tạo bị timeout, chưa biết kết quả — Đối soát chốt (`business/05` §4.5) |
| cod_amount             | bigint                                                                                                                                          | NN                           | BR-SHP-07                                                                                          |
| carrier_fee            | bigint                                                                                                                                          |                              | Cước vận chuyển cửa hàng trả (BR-SHP-03)                                                           |
| creation_input         | jsonb                                                                                                                                           |                              | payload gửi GHN; thời hạn lưu chờ chốt (`business/06` §5)                                          |
| last_error             | text                                                                                                                                            |                              | lỗi tạo/huỷ gần nhất                                                                               |
| last_event_at          | timestamptz                                                                                                                                     |                              | sắp thứ tự sự kiện ([07-async-events-jobs.md](./07-async-events-jobs.md) §1.3)                     |
| handed_over_by         | uuid                                                                                                                                            | FK → users                   |                                                                                                    |
| created_at, updated_at | timestamptz                                                                                                                                     | NN                           |                                                                                                    |

IX `(status, updated_at)` cho Đối soát 15 phút.

#### `shipment_events`

Inbox thô sự kiện GHN.

| Cột             | Kiểu                            | Ràng buộc                   | Ghi chú                                          |
| --------------- | ------------------------------- | --------------------------- | ------------------------------------------------ |
| id              | uuid                            | PK                          |                                                  |
| shipment_id     | uuid                            | FK → shipments RESTRICT, NN |                                                  |
| source          | enum `webhook`/`reconciliation` | NN                          | BR-SHP-06                                        |
| dedup_key       | text                            | NN                          | UK `(shipment_id, dedup_key)`                    |
| ghn_status      | text                            | NN                          |                                                  |
| occurred_at     | timestamptz                     | NN                          |                                                  |
| raw_payload     | jsonb                           | NN                          |                                                  |
| applied_at      | timestamptz                     |                             | null = đang giữ chờ áp dụng (`business/05` §4.2) |
| attempts        | int                             | NN, default 0               |                                                  |
| next_attempt_at | timestamptz                     |                             | lần thử áp dụng lại kế tiếp                      |

### 4.10. Notifications

#### `outbox_events`

ADR 0003, ADR 0007, [07-async-events-jobs.md](./07-async-events-jobs.md) §2.

| Cột                          | Kiểu                                      | Ràng buộc | Ghi chú                                      |
| ---------------------------- | ----------------------------------------- | --------- | -------------------------------------------- |
| id                           | uuid                                      | PK        | = `event_id`                                 |
| type                         | text                                      | NN        | ví dụ `ordering.unexpected-payment-received` |
| aggregate_type, aggregate_id | text, uuid                                | NN        | không FK                                     |
| payload                      | jsonb                                     | NN        | không chứa PII                               |
| status                       | enum `pending`/`enqueued`/`done`/`failed` | NN        | `done` = downstream ack                      |
| attempts                     | int                                       | NN        |                                              |
| next_attempt_at              | timestamptz                               |           |                                              |
| processed_at                 | timestamptz                               |           |                                              |
| created_at                   | timestamptz                               | NN        |                                              |

Partial IX `(next_attempt_at) WHERE status IN ('pending','enqueued')`.

#### `email_logs`

[07-async-events-jobs.md](./07-async-events-jobs.md) §3.2.

| Cột                 | Kiểu                             | Ràng buộc          | Ghi chú         |
| ------------------- | -------------------------------- | ------------------ | --------------- |
| id                  | uuid                             | PK                 |                 |
| outbox_event_id     | uuid                             | FK → outbox_events |                 |
| order_id            | uuid                             | FK → orders        |                 |
| template            | text                             | NN                 |                 |
| locale              | enum `vi`/`en`                   | NN                 | BR-NTF-02       |
| recipient           | citext                           |                    | xoá sau 90 ngày |
| amount              | bigint                           |                    | xoá sau 90 ngày |
| status              | enum `sent`/`failed`/`cancelled` | NN                 |                 |
| attempts            | int                              | NN, default 0      |                 |
| last_error          | text                             |                    |                 |
| provider_message_id | text                             |                    |                 |
| sent_at             | timestamptz                      |                    |                 |
| created_at          | timestamptz                      | NN, IX             |                 |

UK `(outbox_event_id, template)` → một sự kiện chỉ sinh một email mỗi template (chống gửi trùng).

### 4.11. Compliance

#### `consents`

CMP-01..03.

| Cột            | Kiểu                                     | Ràng buộc            | Ghi chú                                |
| -------------- | ---------------------------------------- | -------------------- | -------------------------------------- |
| id             | uuid                                     | PK                   |                                        |
| user_id        | uuid                                     | FK → users RESTRICT  |                                        |
| order_id       | uuid                                     | FK → orders RESTRICT | đồng ý lúc checkout của Khách vãng lai |
| purpose        | enum `data_processing`/`marketing_email` | NN                   |                                        |
| granted        | boolean                                  | NN                   |                                        |
| policy_version | text                                     | NN                   |                                        |
| channel        | enum `signup`/`checkout`/`account`       | NN                   |                                        |
| ip_hmac        | text                                     |                      |                                        |
| created_at     | timestamptz                              | NN                   |                                        |

CHECK ít nhất một trong `user_id`/`order_id`. Chỉ thêm, không sửa — đổi ý là một dòng mới (CMP-02, CMP-03). `policy_version` là bản client đã hiển thị và Backend kiểm khi ghi, không tự gán lại sau đó. 103 triển khai bảng/interface do compliance sở hữu; 98/36 dùng lại. Bù đồng ý sau khi kiểm link/Google dùng `channel=account`, đăng ký mới dùng `signup` (ADR 0026).

#### `data_erasure_requests`

CMP-05, CMP-06, US-1101.

| Cột                           | Kiểu                                                           | Ràng buộc           | Ghi chú                                                                |
| ----------------------------- | -------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------- |
| id                            | uuid                                                           | PK                  |                                                                        |
| user_id                       | uuid                                                           | FK → users RESTRICT | null với đơn vãng lai                                                  |
| guest_phone, guest_order_code | text                                                           |                     | yêu cầu riêng cho đơn vãng lai chưa gắn Tài khoản — cần Staff xác minh |
| channel                       | text                                                           |                     | kênh tiếp nhận yêu cầu                                                 |
| status                        | enum `received`/`verified`/`processing`/`completed`/`rejected` | NN                  |                                                                        |
| steps                         | jsonb                                                          | NN                  | trạng thái từng bước ẩn danh theo module, lỗi cuối                     |
| verified_by                   | uuid                                                           | FK → users          |                                                                        |
| received_at                   | timestamptz                                                    | NN                  |                                                                        |
| completed_at                  | timestamptz                                                    |                     | chỉ khi mọi bước thành công                                            |

#### `data_access_logs`

CMP-07, US-1102. Không ghi khi chỉ mở danh sách đơn.

| Cột             | Kiểu                                                | Ràng buộc               | Ghi chú                     |
| --------------- | --------------------------------------------------- | ----------------------- | --------------------------- |
| id              | uuid                                                | PK                      |                             |
| staff_user_id   | uuid                                                | FK → users RESTRICT, NN |                             |
| action          | enum `view_customer`/`view_order`/`search_by_phone` | NN                      |                             |
| subject_user_id | uuid                                                | FK → users              |                             |
| order_id        | uuid                                                | FK → orders             |                             |
| query_hmac      | text                                                |                         | SĐT tìm kiếm, không lưu thô |
| ip_hmac         | text                                                |                         |                             |
| created_at      | timestamptz                                         | NN, IX                  |                             |

### 4.12. Admin-config

#### `settings`

US-1002. Giá trị cấu hình được: hạn mức COD (BR-PAY-06), Phí ship dự phòng, ngưỡng miễn phí ship (BR-SHP-04), kích thước gói mặc định (BR-SHP-01). Các thời hạn cố định (15/10/7 phút, 7 ngày) **không** nằm ở đây (BR-INV-05).

| Cột        | Kiểu        | Ràng buộc  | Ghi chú                     |
| ---------- | ----------- | ---------- | --------------------------- |
| key        | text        | PK         | ví dụ `cod.max_order_total` |
| value      | jsonb       | NN         |                             |
| updated_by | uuid        | FK → users |                             |
| updated_at | timestamptz | NN         | thay đổi ghi `audit_logs`   |

---

### 4.13. Hạ tầng dùng chung

#### `idempotency_keys`

Hạ tầng dùng chung ([02-modules.md](./02-modules.md) §2), không thuộc riêng module nào.

| Cột             | Kiểu        | Ràng buộc | Ghi chú                                              |
| --------------- | ----------- | --------- | ---------------------------------------------------- |
| id              | uuid        | PK        |                                                      |
| scope           | text        | NN        | ví dụ `checkout.place-order`, `payments.create-link` |
| key             | text        | NN        | header `Idempotency-Key` ([03-api.md](./03-api.md))  |
| request_hash    | text        | NN        | cùng key khác body → `409`                           |
| response_status | int         |           |                                                      |
| response_body   | jsonb       |           |                                                      |
| expires_at      | timestamptz | NN        |                                                      |
| created_at      | timestamptz | NN        |                                                      |

UK `(scope, key)`.

## 5. Ràng buộc toàn vẹn & concurrency

Chi tiết cơ chế (transaction, khoá, thứ tự khoá, cuộc đua thanh toán–hết hạn) ở [`architecture/04-data-consistency.md`](./04-data-consistency.md). Tóm tắt những gì database tự đảm bảo:

### 5.1. CHECK

- `inventory_levels`: `on_hand >= 0`, `reserved >= 0`, `reserved <= on_hand`.
- `cart_items.quantity BETWEEN 1 AND 10`; số lượng ở mọi bảng dòng `> 0`.
- `orders.total > 0` và `total = subtotal - discount_amount + shipping_fee`.
- `order_items.voucher_discount BETWEEN 0 AND line_total`.
- `carts`: đúng một trong `user_id`/`guest_token_hash`; `refunds`: đúng một nguồn tiền.

### 5.2. Unique một phần và exclusion

| Ràng buộc                                                                              | Mục đích                                  |
| -------------------------------------------------------------------------------------- | ----------------------------------------- |
| `carts(user_id) WHERE status = 'active'`                                               | một giỏ active mỗi Tài khoản              |
| `product_images(product_id, color_id) WHERE is_primary`                                | một ảnh chính mỗi màu                     |
| `customer_addresses(user_id) WHERE is_default`                                         | một địa chỉ mặc định                      |
| `inventory_reservations(order_id, variant_id) WHERE status = 'active'`                 | không giữ trùng                           |
| `sale_prices` EXCLUDE theo khoảng thời gian                                            | BR-PRC-02                                 |
| `payment_notifications(gateway, dedup_key)`, `shipment_events(shipment_id, dedup_key)` | xử lý thông báo một lần (BR-PAY-03)       |
| `idempotency_keys(scope, key)`                                                         | retry không tạo đơn/link trùng            |
| `email_logs(outbox_event_id, template)`                                                | chống gửi trùng một email cho một sự kiện |

### 5.3. Bất biến kiểm tra ở service (trong transaction có khoá)

Tổng Hoàn tiền ≤ số thực nhận (BR-REF-06); lượt Voucher (BR-VCH-04, BR-VCH-07); Giá khuyến mãi < Giá bán (BR-PRC-05); chuyển trạng thái Đơn hợp lệ (`business/05` §3); điều chỉnh giảm Tồn kho ≤ Số lượng bán được (BR-INV-11); chống vòng lặp cây Danh mục.

---

## 6. Retention & cleanup

Thời hạn theo [`business/06-compliance.md`](../business/06-compliance.md) §5; job ở [`architecture/07-async-events-jobs.md`](./07-async-events-jobs.md) §4.

| Bảng                                                                                   | Xử lý                                                                                          |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `outbox_events`                                                                        | xoá dòng `done` sau 90 ngày                                                                    |
| `email_logs`                                                                           | sau 90 ngày đặt `recipient`, `amount` = null, giữ dòng                                         |
| `refresh_tokens`, `guest_order_sessions`                                               | xoá dòng hết hạn/đã dùng (job định kỳ); không áp dụng cho lịch sử `auth_email_tokens` (103/97) |
| `checkout_quotes`                                                                      | xoá dòng hết hạn không gắn đơn                                                                 |
| `idempotency_keys`                                                                     | xoá sau `expires_at`                                                                           |
| `carts`                                                                                | `expired` sau 30 ngày không hoạt động (BR-CRT-02), xoá sau đó                                  |
| `payment_notifications.raw_payload`, `shipments.creation_input`, địa chỉ trên `orders` | **[Cần xác minh trước go-live]**, chỉ ẩn danh khi có Yêu cầu xoá dữ liệu                       |
| `users`, `orders`, `customer_addresses`, `consents`                                    | ẩn danh theo CMP-05, không xoá dòng                                                            |

## 7. As-built inventory — database

Các mục §1–§6 phía trên là schema và nguyên tắc **mục tiêu**, không phải mô tả database đã triển khai. Inventory dưới đây dựa trên Prisma source, migration SQL, seed, test và config trong working tree; không kiểm tra một database đang chạy nên không khẳng định migration nào đã được áp dụng ở môi trường cụ thể. `src/generated/`, `node_modules/`, build output và file dependency bị loại trừ.

### 7.1 Prisma source hiện tại

| File                                    | Trách nhiệm, ký hiệu chính và phụ thuộc đáng kể                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma/schema/schema.prisma`           | Prisma generator dùng provider `prisma-client`, output `src/generated/prisma`; datasource PostgreSQL. Model: `Category`, `CategoryTranslation`, `CategoryLanguage`, `Product`, `ProductImage`, `ProductVariant`, `SalePrice`, `Voucher`, `VoucherUsage`, `Size`, `Color`, `Inventory`, `InventoryMovement`, `InventoryStockCount`, `Cart`, `CartItem`, `Order`, `OrderItem`, `AwaitingDispatchItem`, `CheckoutQuote`, `IdempotencyKey`, `AuditLog`, `Payment`, `PaymentNotification`. |
| `prisma/schema/identity.prisma`         | `AccountType`, `UserStatus`, `User`, `CustomerAddress`, `RefreshToken`, `PasswordResetToken`, `EmailVerificationToken`, `Role`, `RolePermission`, `UserRole`; tài khoản, sổ địa chỉ Khách hàng và RBAC. Không khai báo `UserAuthProvider` hay `GuestOrderSession`.                                                                                                                                                                                                                    |
| `prisma/schema/enums.prisma`            | `ProductStatus`, `Gender`, `VoucherType`, `VariantStatus`, `CartStatus`, `OrderStatus`, `PaymentMethod`, `PaymentGateway`, `PaymentStatus`, `PaymentConfirmationSource`, `CategoryTranslationStatus`.                                                                                                                                                                                                                                                                                 |
| `prisma/migrations/migration_lock.toml` | Ghi provider của lịch sử migration là PostgreSQL.                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Cách chia file Prisma: [prisma-conventions.md §1](../conventions/prisma-conventions.md#1-vị-trí-file).

Source model khác schema mục tiêu ở những điểm xác nhận được trực tiếp:

- `Inventory` một dòng mỗi Biến thể (`quantity`, `reserved_quantity`), không có Kho và không có `inventory_reservations` ([ADR 0003](../adr/0003-inventory-reservations-and-transactional-outbox.md) mục Trạng thái triển khai). Sổ biến động là `inventory_movements`, Kiểm kê là `inventory_stock_counts`.
- Mọi số tiền (`ProductVariant.price`, `SalePrice.price`, `Voucher.value`, `Order.*`, `OrderItem.*`, `CheckoutQuote.*`, `Payment.amount_*`) là `BigInt` VND.
- `Cart.userId`, `Order.userId` nullable. Giỏ vãng lai dùng `carts.session_id` (`varchar(64)`, unique, lưu nguyên văn giá trị header `X-Cart-Session`; Backend chỉ sinh UUID khi client không gửi header, không kiểm định dạng giá trị client gửi — [modules/cart.md §4](./modules/cart.md#4-api)) và `expires_at`, không có `guest_token_hash`.
- Mã đơn là `orders.order_number`, không phải `orders.code`; `order_items` thay cho `order_lines`.
- Chưa có model: shipment, refund/return, order status history, order flags, COD collection, consent, outbox, email log, settings.
- `User.email` là `varchar(255)` unique, không phải `citext`.

Đây là khác biệt source-schema, không phải tuyên bố trạng thái runtime/deploy.

**Quyết định sở hữu địa chỉ:** target `customer_addresses` do module tương lai `customer` sở hữu. Hiện model `CustomerAddress` nằm trong `identity.prisma` và API sổ địa chỉ ở `GET/POST/PATCH/DELETE /me/addresses` của `identity` (`me.controller.ts`); chưa có module `customer` ([Ticket 57](../../supporting/plan/tasks/todo/57-users-table-ownership/spec.md)).

### 7.2 Migration history đã có trong source

Các file dưới đây là migration artifacts, theo timestamp; migration mới nhất trong working tree là `20261129120000_payments`. Nội dung mô tả theo thay đổi trong SQL, không khẳng định đã chạy trong môi trường nào.

| File                                                                             | Thay đổi chính                                                                                                                                                                |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma/migrations/20260910101956_init/migration.sql`                            | Tạo schema khởi đầu cho user, catalog, inventory, cart, order, RBAC đời đầu và token xác thực; bổ sung index/constraints.                                                     |
| `prisma/migrations/20260911030156_init_ecommerce/migration.sql`                  | Bổ sung index cho các truy vấn e-commerce ban đầu.                                                                                                                            |
| `prisma/migrations/20260915100403_require_user_profile_fields/migration.sql`     | Bổ sung yêu cầu profile fields cho User.                                                                                                                                      |
| `prisma/migrations/20260915165859_add_email_verification_attempts/migration.sql` | Thêm số lần thử vào email verification token.                                                                                                                                 |
| `prisma/migrations/20260919102332_add_authorization_version/migration.sql`       | Thêm version phục vụ invalidation phiên trên User.                                                                                                                            |
| `prisma/migrations/20260919102648_rename_admin_to_master_admin/migration.sql`    | Đổi/seed lại tên role Admin hiện hành.                                                                                                                                        |
| `prisma/migrations/20261106090000_four_actor_roles/migration.sql`                | Đổi mô hình thành AccountType bốn actor, chuẩn hoá trạng thái tài khoản/token và loại bỏ role tables đời đầu trước khi RBAC mới được thêm.                                    |
| `prisma/migrations/20261106100000_audit_logs/migration.sql`                      | Tạo `audit_logs` cùng các index.                                                                                                                                              |
| `prisma/migrations/20261106110000_product_status_archive/migration.sql`          | Chuẩn hoá product/variant status sang archived và thêm các ràng buộc liên quan.                                                                                               |
| `prisma/migrations/20261106120000_sizes_colors_variant_rules/migration.sql`      | Tạo/seed bảng size, color; bổ sung ràng buộc SKU/variant, giá và ảnh.                                                                                                         |
| `prisma/migrations/20261106130000_nested_categories/migration.sql`               | Thêm quan hệ parent cho category và index.                                                                                                                                    |
| `prisma/migrations/20261113090000_rbac_roles_permissions/migration.sql`          | Tạo roles, role permissions, user roles; seed role/quyền hệ thống.                                                                                                            |
| `prisma/migrations/20261113120000_unaccent_search/migration.sql`                 | Cài extension cần cho tìm kiếm không dấu.                                                                                                                                     |
| `prisma/migrations/20261113150000_product_gender/migration.sql`                  | Thêm enum/field gender cho Product.                                                                                                                                           |
| `prisma/migrations/20261113180000_sale_prices/migration.sql`                     | Tạo sale prices, index/ràng buộc khoảng thời gian và seed quyền.                                                                                                              |
| `prisma/migrations/20261114090000_vouchers/migration.sql`                        | Tạo voucher và enum, index/ràng buộc, seed quyền.                                                                                                                             |
| `prisma/migrations/20261119000000_category_content/migration.sql`                | Bổ sung field nội dung category/translation và trạng thái translation.                                                                                                        |
| `prisma/migrations/20261119100000_category_locale_translations/migration.sql`    | Tạo `category_translations`, thêm `source_version`, migrate dữ liệu/trạng thái Anh cũ sang locale table.                                                                      |
| `prisma/migrations/20261120090000_category_language_enablement/migration.sql`    | Tạo bảng `category_languages`, seed locale và bổ sung generation/state cho translation.                                                                                       |
| `prisma/migrations/20261122190000_cod_checkout/migration.sql`                    | Tạo `checkout_quotes`, `idempotency_keys`, `voucher_usages`, enum `PaymentMethod`; đổi `OrderStatus`; đổi tiền của `orders`/`order_items` sang `BIGINT` và thêm cột bản chụp. |
| `prisma/migrations/20261122190000_customer_profile_addresses/migration.sql`      | Tạo `customer_addresses`; thêm `users.google_subject` unique.                                                                                                                 |
| `prisma/migrations/20261122193000_guest_carts/migration.sql`                     | Thêm `carts.session_id` (unique), `expires_at`, index hết hạn; unique `(cart_id, variant_id)` trên `cart_items`.                                                              |
| `prisma/migrations/20261122194000_inventory_movements_counts/migration.sql`      | Tạo `inventory_movements` và `inventory_stock_counts`.                                                                                                                        |
| `prisma/migrations/20261122200000_checkout_awaiting_dispatch/migration.sql`      | Tạo `awaiting_dispatch_items`.                                                                                                                                                |
| `prisma/migrations/20261129120000_payments/migration.sql`                        | Tạo `payments`, `payment_notifications` (UK `(gateway, dedup_key)`) và các enum Thanh toán.                                                                                   |

### 7.3 Runtime DB wiring, seed và test

| File(s)                                                     | Trách nhiệm, ký hiệu chính và phụ thuộc đáng kể                                                                                                                                                                                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/infrastructure/database/prisma.service.ts`             | `PrismaService` extends generated Prisma Client, khởi tạo `PrismaPg` bằng `DATABASE_URL`, connect/disconnect theo Nest lifecycle.                                                                                                                                          |
| `src/infrastructure/database/prisma.module.ts`              | `PrismaModule` global, export `PrismaService`.                                                                                                                                                                                                                             |
| `src/infrastructure/database/prisma-error.util.ts`          | `getUniqueConstraintTarget()` đọc meta P2002; `writeUnique()` bắt race unique trên write và ném `ConflictException` cho field được chỉ định.                                                                                                                               |
| `src/infrastructure/audit/audit-log.service.ts`             | `AuditLogService.record(entry)` ghi `auditLog` trong transaction đang mở và đính kèm `requestId`; chữ ký cũ `record(tx, entry)` còn giữ (Ticket 56).                                                                                                                       |
| `src/infrastructure/audit/audit.module.ts`                  | `AuditModule` đăng ký và export `AuditLogService`.                                                                                                                                                                                                                         |
| `prisma/seed.ts`                                            | Khởi tạo Prisma qua `PrismaPg`; seed locale, system Admin/Staff permissions, bootstrap Admin (`argon2`) và catalog mẫu (size/color/category/product/variant/inventory) theo upsert/idempotent pattern. Đọc env trực tiếp vì chạy standalone, như comment trong source nêu. |
| `test/system/catalog/category-locale-migration.e2e-spec.ts` | Chạy migrations đến trước locale migration trong schema PostgreSQL tách biệt, chèn các trạng thái editorial legacy, áp migration và kiểm preservation/unique key. Cần PostgreSQL qua `DATABASE_URL`.                                                                       |
| `test/support/create-test-app.ts`                           | Test bootstrap tạo Nest app thật, áp `configureApp` và stub throttling/storage theo mục tiêu test; rate-limit test có thể dùng guard thật.                                                                                                                                 |
| `test/support/create-test-user.ts`                          | Tạo user test qua `PrismaService`, role hệ thống và email ngẫu nhiên.                                                                                                                                                                                                      |

### 7.4 Cấu hình database/repository được kiểm tra

- `prisma7.config.ts` trỏ schema tới `prisma/schema`, migration path tới `prisma/migrations`, seed tới `tsx prisma/seed.ts` và URL datasource tới `DATABASE_URL`.
- `package.json` khai báo `prisma:generate`, `db:seed`, `build`, `test`, `test:e2e`, `typecheck`; dependencies database gồm `@prisma/client`, `@prisma/adapter-pg`, `pg`, `prisma`.
- `tsconfig.json` bật TypeScript strict/NodeNext, đặt alias `#src/*` và cấu hình type roots dùng chung.
- `tsconfig.build.json` giới hạn build vào `src/` và loại test/generated files theo cấu hình.
- `nest-cli.json` đặt `src` làm source root cho Nest CLI.
- `docker-compose.yml` chỉ định nghĩa Redis 8 và Mailpit; không có PostgreSQL. Local dùng PostgreSQL cài trên máy qua `DATABASE_URL`.
- `.env.example` yêu cầu `DATABASE_URL`; Redis/S3/payment/shipping được đánh dấu `[PLANNED]`.
- `.gitignore` loại `src/generated/prisma`, `.env`, `dist`, `node_modules` và coverage khỏi source control.
- `Dockerfile` multi-stage Node 24 cài dependencies, generate Prisma Client rồi build; runtime copy `dist`, generated client và `prisma/`, không chạy migration ở container entrypoint.
- `vitest.config.ts` cấu hình unit runner và alias `#src/*` về source.
- `vitest.config.e2e.ts` lọc các file `*.e2e-spec.ts`.
- Migration test đã inventory ở trên là test database được kiểm tra trong phạm vi này; các e2e runtime system/shared khác có danh sách per-file tại [02-modules.md §5.3](./02-modules.md#53-test-và-repository-entrypoints-liên-quan). Không thấy test về `customer_addresses`/address management trong scope đã kiểm tra.
