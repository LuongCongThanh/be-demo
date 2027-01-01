# Thiết kế Database (schema mục tiêu)

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Đây là schema **mục tiêu** cho lần tái cấu trúc toàn bộ source, suy ra từ [`business/`](../business/) (nguồn ưu tiên), [`adr/`](../adr/) và [`architecture/`](./). Không mô tả schema đang migrate. Thuật ngữ theo [GLOSSARY.md](../../../GLOSSARY.md). Quy tắc nghiệp vụ được **tham chiếu** bằng mã `BR-*`, `US-*`, `CMP-*`, ADR và không chép lại ở đây.

## 1. Tổng quan

PostgreSQL, 52 bảng chia theo module (xem [`architecture/01-system.md`](01-system.md)). Mỗi bảng chỉ do **một** module ghi. Bảng dưới là nguồn duy nhất cho quyền sở hữu bảng; module khác chỉ đọc/ghi qua service công khai của module sở hữu ([01-system.md §7](01-system.md#7-quyền-sở-hữu-dữ-liệu)). Tên module theo [01-system.md §6](01-system.md#6-danh-sách-module-mục-tiêu); tiêu đề nhóm ở §4 chỉ để chia mục. Ngoại lệ duy nhất: `audit_logs` (chỉ thêm), module khác ghi qua hạ tầng `infrastructure/audit`.

| Module             | Bảng                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth               | `users` (cột đăng nhập), `user_auth_providers`, `refresh_tokens`, `auth_email_tokens`, `account_disablements`                                                                                                                                                                                                                                                                             |
| user-profile       | `users` (cột hồ sơ: họ tên, số điện thoại, ngôn ngữ), `customer_addresses` ([ADR 0023](../adr/0023-split-identity-into-auth-and-user-profile.md))                                                                                                                                                                                                                                         |
| catalog            | `categories`, `category_translations`, `category_languages`, `products`, `sizes`, `colors`, `product_variants`, `product_images`, `product_sales_stats`; `sale_prices` (feature `pricing/`); `size_chart_values` (feature `size-chart/`); `fabrics`, `product_fabrics` (feature `fabric/`, `product/`); `suit_components` (feature `product/`); `style_options` (feature `style-option/`) |
| voucher            | `vouchers`, `voucher_usages`                                                                                                                                                                                                                                                                                                                                                              |
| cart               | `carts`, `cart_items`                                                                                                                                                                                                                                                                                                                                                                     |
| inventory          | `warehouses`, `inventory_levels`, `inventory_reservations`, `awaiting_dispatch_items`, `inventory_movements`, `stock_counts`                                                                                                                                                                                                                                                              |
| ordering           | `checkout_quotes`, `orders`, `order_items`, `order_status_histories`, `order_flags`                                                                                                                                                                                                                                                                                                       |
| payment            | `payments`, `payment_notifications`, `cod_collections`                                                                                                                                                                                                                                                                                                                                    |
| returns-refunds    | `refunds`, `returns`, `return_items`                                                                                                                                                                                                                                                                                                                                                      |
| fulfillment        | `provinces`, `wards`, `ghn_ward_mappings`, `shipments`, `shipment_events`                                                                                                                                                                                                                                                                                                                 |
| notification       | `email_logs`                                                                                                                                                                                                                                                                                                                                                                              |
| administration     | `settings`, `audit_logs`, `consents`, `data_erasure_requests`, `data_erasure_request_orders`, `data_access_logs`                                                                                                                                                                                                                                                                          |
| hạ tầng dùng chung | `outbox_events` (`infrastructure/outbox`), `idempotency_keys` (`infrastructure/idempotency`)                                                                                                                                                                                                                                                                                              |

---

## 2. Sơ đồ quan hệ

Chỉ vẽ khoá và quan hệ; cột đầy đủ ở mục 4.

### 2.1. Identity

```mermaid
erDiagram
    USERS ||--o{ USER_AUTH_PROVIDERS : "đăng nhập qua"
    USERS ||--o{ REFRESH_TOKENS : ""
    USERS ||--o{ AUTH_EMAIL_TOKENS : ""
    USERS ||--o{ ACCOUNT_DISABLEMENTS : "bị khoá"
    USERS ||--o{ AUDIT_LOGS : "actor"
```

### 2.1a. Customer (target-only)

`customer_addresses` thuộc module `user-profile`. Bảng `users` chia sở hữu theo cột: `auth` ghi email, mật khẩu, `google_subject`, Trạng thái, `session_version`, loại Tài khoản; `user-profile` ghi họ tên, số điện thoại, ngôn ngữ ([ADR 0023](../adr/0023-split-identity-into-auth-and-user-profile.md)). Quan hệ target là User sở hữu nhiều địa chỉ. Địa chỉ giữ mã tỉnh, mã phường nhưng không có FK sang `provinces`/`wards` (Ticket 127).

```mermaid
erDiagram
    USERS ||--o{ CUSTOMER_ADDRESSES : "sổ địa chỉ"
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
    COLORS ||--o{ FABRICS : ""
    PRODUCTS ||--o{ PRODUCT_FABRICS : "May đo"
    FABRICS ||--o{ PRODUCT_FABRICS : ""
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
    USERS |o--o{ ORDERS : "null chỉ ở đơn lịch sử chưa gắn"
    CHECKOUT_QUOTES ||--o| ORDERS : "khớp Tính thử"
    ORDERS ||--o{ ORDER_ITEMS : ""
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : ""
    ORDERS ||--o{ ORDER_STATUS_HISTORIES : ""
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
    ORDERS ||--o{ CONSENTS : "bằng chứng checkout lịch sử"
    DATA_ERASURE_REQUESTS }o--o| USERS : ""
    DATA_ERASURE_REQUESTS ||--o{ DATA_ERASURE_REQUEST_ORDERS : ""
    ORDERS ||--o{ DATA_ERASURE_REQUEST_ORDERS : "đơn lịch sử đã xác minh"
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
- **CHECK** cho bất biến cục bộ một dòng (số lượng > 0, tồn kho ≥ 0, giá KM < giá bán…). Bất biến **liên dòng** nằm ở service trong transaction có khoá ([04-data-flows.md](04-data-flows.md)).
- **Tìm kiếm tên không dấu** (BR-CAT-13): cột sinh `products.search_name` = `lower(unaccent(name))` + index `pg_trgm` GIN.

---

## 4. Chi tiết từng bảng

Ký hiệu: **PK**, **FK**, **UK** (unique), **NN** (not null), **IX** (index).

### 4.1. Identity

#### `users`

Một dòng cho mỗi Tài khoản: Khách hàng, Staff hoặc Admin (`business/02` §1). Mỗi email chỉ thuộc một Tài khoản.

| Cột                    | Kiểu                               | Ràng buộc        | Ghi chú                                                                                      |
| ---------------------- | ---------------------------------- | ---------------- | -------------------------------------------------------------------------------------------- |
| id                     | uuid                               | PK               |                                                                                              |
| role                   | enum `CUSTOMER`/`STAFF`/`ADMIN`    | NN               | ADR 0005. `GUEST` không có dòng                                                              |
| email                  | citext                             | UK, NN           | so khớp không phân biệt hoa thường                                                           |
| email_verified_at      | timestamptz                        |                  |                                                                                              |
| password_hash          | text                               |                  | null khi chưa đặt mật khẩu/Google mới; Google cũ giữ theo 104 nếu không rõ nguồn gốc hash    |
| full_name              | text                               |                  | Khách hàng mới bắt buộc; Staff chưa đặt tên cho phép null (97)                               |
| phone                  | text                               |                  |                                                                                              |
| locale                 | enum `vi`/`en`                     | NN, default `vi` | BR-NTF-02, US-505                                                                            |
| status                 | enum `PENDING`/`ACTIVE`/`DISABLED` | NN               | PENDING ở 96/104; Đã ẩn danh bổ sung bởi 114                                                 |
| session_version        | int                                | NN, default 0    | tăng khi vô hiệu hoá/đổi mật khẩu → mọi phiên mất hiệu lực ngay (`business/02` §4, ADR 0005) |
| anonymized_at          | timestamptz                        |                  | CMP-05                                                                                       |
| created_at, updated_at | timestamptz                        | NN               |                                                                                              |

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

| Cột                    | Kiểu        | Ràng buộc                  | Ghi chú                                     |
| ---------------------- | ----------- | -------------------------- | ------------------------------------------- |
| id                     | uuid        | PK                         |                                             |
| user_id                | uuid        | FK → users CASCADE, NN, IX | US-504                                      |
| recipient_name, phone  | text        | NN                         |                                             |
| province_code          | text        | NN                         | BR-ORD-04 (2 cấp); không FK, kiểm ở service |
| ward_code              | text        | NN                         | như `province_code`                         |
| street_address         | text        | NN                         |                                             |
| is_default             | boolean     | NN                         | partial UK `(user_id) WHERE is_default`     |
| created_at, updated_at | timestamptz | NN                         |                                             |

#### `refresh_tokens`

Chỉ lưu **hash** token; `refresh_tokens` xoay vòng mỗi lần refresh. Hai bảng token email cũ được giữ trong PR trung gian, gỡ ở 103 sau khi chuyển hết producer/consumer (ADR 0026).

| Cột                 | Kiểu        | Ràng buộc                  | Ghi chú                                                                                                                                                         |
| ------------------- | ----------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                  | uuid        | PK                         |                                                                                                                                                                 |
| user_id             | uuid        | FK → users CASCADE, NN, IX |                                                                                                                                                                 |
| token_hash          | text        | UK, NN                     |                                                                                                                                                                 |
| expires_at          | timestamptz | NN                         |                                                                                                                                                                 |
| session_version     | int         | NN                         | _(chỉ `refresh_tokens`)_ khác `users.session_version` → token vô hiệu                                                                                           |
| revoked_at          | timestamptz |                            | thời điểm thu hồi refresh token                                                                                                                                 |
| rotated_at          | timestamptz |                            | _(chỉ `refresh_tokens`)_ đặt cùng `revoked_at` khi xoay vòng; gửi lại token đã xoay vòng là reuse (BR-AUTH-05), token chỉ bị thu hồi thì chỉ `401` (Ticket 100) |
| user_agent, ip_hmac | text        |                            | _(chỉ `refresh_tokens`)_ IP dạng HMAC ([05-auth-security.md](./05-auth-security.md) §8)                                                                         |
| created_at          | timestamptz | NN                         |                                                                                                                                                                 |

#### `auth_email_tokens`

Theo 96/97 và [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md). Đã có từ Ticket 96 (migration `20261209120000_auth_email_tokens`) với hai loại `ACTIVATION`, `PASSWORD_RESET` (enum Prisma `AuthEmailTokenType`, viết hoa như các enum khác); 97 thêm `INVITATION`. Partial unique index `auth_email_tokens_one_usable_per_type (user_id, type) WHERE used_at IS NULL AND revoked_at IS NULL`: tối đa một token cùng loại còn dùng được mỗi Tài khoản.

| Cột                 | Kiểu                                            | Ràng buộc                  | Ghi chú                                            |
| ------------------- | ----------------------------------------------- | -------------------------- | -------------------------------------------------- |
| id                  | uuid                                            | PK                         |                                                    |
| user_id             | uuid                                            | FK → users CASCADE, NN, IX | Auth sở hữu                                        |
| type                | enum `ACTIVATION`/`PASSWORD_RESET`/`INVITATION` | NN                         | Lời mời thêm ở 97                                  |
| token_hash          | text                                            | UK, NN                     | Không lưu token thô                                |
| expires_at          | timestamptz                                     | NN                         | Kích hoạt/Lời mời 24 giờ, reset 1 giờ              |
| used_at, revoked_at | timestamptz                                     |                            | Chưa dùng, chưa thu hồi và chưa hết hạn mới hợp lệ |
| created_at          | timestamptz                                     | NN                         |                                                    |

Phát hành/thay thế/dùng token khoá theo Tài khoản, kiểm lại điều kiện trong giao dịch; tối đa một token cùng loại còn dùng được, không dùng hai lần. Dùng token cùng giao dịch với đổi mật khẩu/trạng thái, đồng ý nếu thiếu và cấp phiên. Không áp job xoá reset/verification cũ cho lịch sử bảng này: 97 cần Lời mời mới nhất để suy ra trạng thái.

#### `account_disablements`

Lần khoá: một dòng mỗi lần vô hiệu hoá Tài khoản. Auth sở hữu vì Auth sở hữu Trạng thái Tài khoản; có từ Ticket 97 (migration `20261210100000_staff_invitations`). Chỉ thêm, không sửa, không xoá. Ghi cùng giao dịch với việc đặt `DISABLED`, tăng `session_version`, thu hồi refresh token và token email còn dùng được (`AuthService.disableAccount`). Tài khoản đã `DISABLED` thì không ghi thêm dòng.

| Cột         | Kiểu        | Ràng buộc               | Ghi chú                                                 |
| ----------- | ----------- | ----------------------- | ------------------------------------------------------- |
| id          | uuid        | PK                      |                                                         |
| user_id     | uuid        | FK → users CASCADE, NN  | Tài khoản bị khoá                                       |
| disabled_by | uuid        | FK → users RESTRICT, NN | Admin thực hiện                                         |
| disabled_at | timestamptz | NN, default now         |                                                         |
| reason      | text        |                         | Null được với Staff; Ticket 101 bắt buộc với Khách hàng |

IX `(user_id, disabled_at DESC)`, `(disabled_by)`.

#### `audit_logs`

Mọi thao tác ghi trên back-office (`business/02` §4). Chỉ thêm, không sửa. Thuộc module `administration`; cách ghi theo ngoại lệ ở §1.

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

| Cột                    | Kiểu                                                              | Ràng buộc                          | Ghi chú                                                                                     |
| ---------------------- | ----------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
| id                     | uuid                                                              | PK                                 |                                                                                             |
| category_id            | uuid                                                              | FK → categories RESTRICT, NN       |                                                                                             |
| name                   | text                                                              | NN                                 | BR-CAT-10                                                                                   |
| search_name            | text                                                              | generated, IX GIN trgm             | bỏ dấu, lowercase (BR-CAT-13)                                                               |
| slug                   | text                                                              | UK, NN                             |                                                                                             |
| description            | text                                                              |                                    |                                                                                             |
| weight_grams           | int                                                               | nullable, CHECK > 0 khi có giá trị | BR-CAT-06, BR-CAT-28                                                                        |
| garment_type           | enum `GarmentType` `JACKET`/`TROUSERS`/`WAISTCOAT`/`SHIRT`/`SUIT` | nullable                           | BR-CAT-22; có giá trị thì Giới tính chỉ `MEN`/`WOMEN` (Backend kiểm)                        |
| fit                    | enum `Fit` `SLIM`/`REGULAR`/`LOOSE`                               | nullable                           | BR-CAT-22; bắt buộc để Hàng có sẵn hợp lệ khi có Loại trang phục khác `SUIT` (Backend kiểm) |
| ready_to_wear_enabled  | boolean                                                           | NN, DEFAULT true                   | BR-CAT-20.1: bán Hàng có sẵn                                                                |
| bespoke_enabled        | boolean                                                           | NN, DEFAULT false                  | BR-CAT-20.1: bán May đo                                                                     |
| bespoke_price_from     | bigint                                                            | nullable, CHECK > 0 khi có giá trị | BR-CAT-21: Giá từ (VND)                                                                     |
| status                 | enum `draft`/`active`/`archived`                                  | NN                                 | BR-CAT-07, BR-CAT-09                                                                        |
| published_at           | timestamptz                                                       |                                    | sắp xếp "mới nhất"                                                                          |
| created_at, updated_at | timestamptz                                                       | NN                                 |                                                                                             |

IX `(category_id, status, published_at DESC)`.

`weight_grams` nullable (đã áp ở [Ticket 80](../../supporting/plan/tasks/done/80-product-offerings-publish-rule.md)): Nháp được bổ sung sau, Sản phẩm chỉ May đo và Bộ vest không cần cân nặng. Điều kiện Hàng có sẵn hợp lệ khi đăng bán được kiểm theo BR-CAT-20 ở Backend; DB chỉ giữ CHECK `> 0`. Sản phẩm hiện có được đặt `ready_to_wear_enabled = true`, `bespoke_enabled = false`.

Chỉ gán Danh mục lá (BR-CAT-32) và tối thiểu 3 ảnh khi đăng bán (BR-CAT-29) không có ràng buộc DB riêng: Backend kiểm khi ghi, giữ đúng khi thao tác đồng thời bằng khoá hàng trong transaction ([Ticket 118](../../supporting/plan/tasks/done/118-category-tree-leaf-only.md), [Ticket 80](../../supporting/plan/tasks/done/80-product-offerings-publish-rule.md)).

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

#### `size_chart_values`

Bảng số đo (BR-CAT-23, US-806): mỗi ô một hàng. Enum `BodyMeasurement`: `CHEST`, `WAIST`, `HIP`, `SHOULDER_WIDTH`, `SLEEVE_LENGTH`, `INSEAM`, `NECK`; cột của từng Loại trang phục do code quyết định theo BR-CAT-23.

| Cột                    | Kiểu            | Ràng buộc                           | Ghi chú                                |
| ---------------------- | --------------- | ----------------------------------- | -------------------------------------- |
| garment_type           | GarmentType     | PK, NN, CHECK `<> 'SUIT'`           | Bộ vest dùng bảng của từng món         |
| gender                 | Gender          | PK, NN, CHECK `IN ('MEN', 'WOMEN')` |                                        |
| size_id                | uuid            | PK, FK → sizes RESTRICT, NN, IX     | size đã ẩn giữ dòng cũ                 |
| measurement            | BodyMeasurement | PK, NN                              |                                        |
| value_mm               | int             | NN, CHECK `> 0 AND % 5 = 0`         | lưu mm, API trả cm bội 0,5 (BR-CAT-23) |
| created_at, updated_at | timestamptz     | NN                                  |                                        |

PK `(garment_type, gender, size_id, measurement)`.

#### `fabrics`

Danh mục Vải do Admin quản lý (BR-CAT-24, US-807 AC1, [Ticket 81](../../supporting/plan/tasks/done/81-fabrics-and-style-options.md)). Không lưu số mét. Enum `FabricPattern`: `SOLID`, `STRIPE`, `CHECK`, `HERRINGBONE`, `OTHER`; `FabricSeason`: `SPRING_SUMMER`, `AUTUMN_WINTER`, `ALL_SEASON`; `FabricSource`: `IN_STORE`, `SUPPLIER_ORDER`.

| Cột                    | Kiểu         | Ràng buộc                    | Ghi chú                                |
| ---------------------- | ------------ | ---------------------------- | -------------------------------------- |
| id                     | uuid         | PK                           |                                        |
| code                   | varchar(30)  | UK, NN, CHECK `^[A-Z0-9-]+$` | không sửa sau khi tạo                  |
| name, composition      | text         | NN                           |                                        |
| super_grade            | int          | nullable, CHECK `80..250`    | cấp Super, chỉ Vải len                 |
| weight_grams_per_meter | int          | NN, CHECK `> 0`              |                                        |
| pattern, season        | enum         | NN                           | storefront lọc theo hai cột này và màu |
| source                 | FabricSource | NN                           | nhãn nguồn                             |
| color_id               | uuid         | FK → colors RESTRICT, NN     | một màu đang hiện trong bảng màu       |
| image_storage_key      | text         | nullable                     | `fabrics/<id>/<uuid>`                  |
| is_hidden              | boolean      | NN, DEFAULT false            | Vải đã gắn Sản phẩm chỉ ẩn, không xoá  |
| created_at, updated_at | timestamptz  | NN                           |                                        |

#### `product_fabrics`

Danh sách Vải chọn được của Sản phẩm May đo (BR-CAT-25.2). PK `(product_id, fabric_id)`; `product_id` FK → products CASCADE, `fabric_id` FK → fabrics RESTRICT, IX. Ẩn Vải hoặc thay danh sách làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối thì Backend từ chối (BR-CAT-20.3), dưới khoá hàng trong transaction.

#### `suit_components`

Các món của Bộ vest (BR-CAT-26.2, ADR 0020). PK `(suit_id, garment_type)`: tối đa một món mỗi loại; `garment_type` CHECK ∈ `JACKET`, `TROUSERS`, `WAISTCOAT` và bằng Loại trang phục của món; `suit_id` FK → products CASCADE, `component_id` FK → products RESTRICT, IX; CHECK `suit_id <> component_id`. Món đang liên kết không đổi Loại trang phục, Giới tính. Thứ tự khoá: món trước, Bộ vest sau; thao tác làm Bộ vest `active` mất Phương thức bán hợp lệ cuối bị từ chối (BR-CAT-20.5). Giỏ hàng, Đơn hàng không đọc bảng này.

#### `style_options`

Kiểu ve và Kiểu cổ chung một bảng (BR-CAT-25.3), phân biệt bằng enum `StyleOptionKind` (`LAPEL`, `COLLAR`): `id` PK, `kind` NN, `name` NN, `image_storage_key` nullable (`style-options/<id>/<uuid>`), `is_hidden` NN, `created_at`, `updated_at`; IX `(kind, is_hidden)`. Chưa nơi nào tham chiếu nên xoá được.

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

| Cột         | Kiểu    | Ràng buộc                 | Ghi chú                                                                                                               |
| ----------- | ------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| id          | uuid    | PK                        |                                                                                                                       |
| product_id  | uuid    | FK → products CASCADE, NN |                                                                                                                       |
| color_id    | uuid    | FK → colors RESTRICT      | ảnh theo màu; NULL = ảnh chung (BR-CAT-05)                                                                            |
| storage_key | text    | NN                        | key object storage, không lưu URL tuyệt đối                                                                           |
| sort_order  | int     | NN                        |                                                                                                                       |
| is_primary  | boolean | NN                        | partial UK `(product_id, color_id) WHERE is_primary`; ảnh chung: `(product_id) WHERE is_primary AND color_id IS NULL` |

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

| Cột                    | Kiểu                   | Ràng buộc                            | Ghi chú                                                 |
| ---------------------- | ---------------------- | ------------------------------------ | ------------------------------------------------------- |
| id                     | uuid                   | PK                                   |                                                         |
| code                   | varchar(32)            | UK, NN, CHECK = upper(code)          | BR-VCH-09; không đổi sau khi tạo (BR-VCH-11)            |
| type                   | enum `PERCENT`/`FIXED` | NN                                   | BR-VCH-03                                               |
| value                  | bigint                 | NN, CHECK > 0 và ≤ 100 khi `PERCENT` | % hoặc số tiền                                          |
| max_discount           | bigint                 | CHECK null hoặc (`PERCENT` và > 0)   | chỉ `PERCENT`                                           |
| min_subtotal           | bigint                 | NN, default 0, CHECK ≥ 0             | BR-VCH-04                                               |
| total_limit            | int                    | CHECK null hoặc > 0                  | null = không giới hạn                                   |
| per_buyer_limit        | int                    | CHECK null hoặc > 0                  | BR-VCH-07                                               |
| used_count             | int                    | NN, default 0, CHECK ≥ 0             | đếm có khoá dòng ([04-data-flows.md](04-data-flows.md)) |
| starts_at, ends_at     | timestamptz            | NN, CHECK ends_at > starts_at        |                                                         |
| is_active              | boolean                | NN, default true                     |                                                         |
| created_by             | uuid                   | FK → users RESTRICT, NN              |                                                         |
| created_at, updated_at | timestamptz            | NN                                   |                                                         |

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

| Cột                    | Kiểu                        | Ràng buộc                  | Ghi chú                                            |
| ---------------------- | --------------------------- | -------------------------- | -------------------------------------------------- |
| id                     | uuid                        | PK                         |                                                    |
| user_id                | uuid                        | FK → users CASCADE, NN, IX | mỗi Giỏ thuộc một Khách hàng (BR-CRT-01, ADR 0027) |
| status                 | enum `active`/`checked_out` | NN                         |                                                    |
| last_activity_at       | timestamptz                 | NN, IX                     | không có TTL được quy định trong business          |
| created_at, updated_at | timestamptz                 | NN                         |                                                    |

Partial UK `(user_id) WHERE status = 'active'`. Khoá dòng khi checkout (ADR 0009). Giỏ của Khách hàng không tự hết hạn; chính sách lưu trữ chưa được quy định và không thêm TTL/job trước khi có quyết định nghiệp vụ.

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

| Cột          | Kiểu        | Ràng buộc                          | Ghi chú                                |
| ------------ | ----------- | ---------------------------------- | -------------------------------------- |
| id           | uuid        | PK                                 |                                        |
| variant_id   | uuid        | FK → product_variants RESTRICT, NN |                                        |
| warehouse_id | uuid        | FK → warehouses RESTRICT, NN       |                                        |
| on_hand      | int         | NN, CHECK ≥ 0                      | Tồn kho (đã trừ hàng đã bán, ADR 0010) |
| updated_at   | timestamptz | NN                                 |                                        |

UK `(variant_id, warehouse_id)`. Không có bộ đếm Giữ hàng: Số lượng bán được = `max(0, on_hand − tổng quantity của inventory_reservations active có expires_at > clock_timestamp())` (BR-INV-02), tính lúc đọc.

#### `inventory_reservations`

Giữ hàng 15 phút của đơn online (BR-INV-05, ADR 0003).

| Cột                    | Kiểu                                           | Ràng buộc                 | Ghi chú                       |
| ---------------------- | ---------------------------------------------- | ------------------------- | ----------------------------- |
| id                     | uuid                                           | PK                        |                               |
| order_id               | uuid                                           | FK → orders RESTRICT, NN  |                               |
| variant_id             | uuid                                           | FK → product_variants, NN |                               |
| warehouse_id           | uuid                                           | FK → warehouses, NN       |                               |
| quantity               | int                                            | NN, CHECK > 0             |                               |
| status                 | enum `active`/`converted`/`released`/`expired` | NN                        |                               |
| expires_at             | timestamptz                                    | NN                        | = thời điểm đặt đơn + 15 phút |
| resolved_at            | timestamptz                                    |                           |                               |
| created_at, updated_at | timestamptz                                    | NN                        |                               |

Partial UK `(order_id, variant_id) WHERE status = 'active'`. IX `(status, expires_at)` cho job hết hạn; IX `order_id`, `variant_id`. Đổi trạng thái chỉ từ `active` (`WHERE status = 'active'`), ghi `resolved_at`.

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

| Cột                                                               | Kiểu                                                                                                                      | Ràng buộc                                                                     | Ghi chú                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| id                                                                | uuid                                                                                                                      | PK                                                                            |                                                                                                       |
| code                                                              | text                                                                                                                      | UK, NN                                                                        | `FS<YYMM>-XXXXXX` ngẫu nhiên (BR-ORD-03)                                                              |
| user_id                                                           | uuid                                                                                                                      | FK → users RESTRICT, IX                                                       | null chỉ với Đơn hàng lịch sử chưa gắn; đơn mới bắt buộc có Tài khoản (ADR 0027, BR-ORD-12)           |
| quote_id                                                          | uuid                                                                                                                      | FK → checkout_quotes, UK                                                      |                                                                                                       |
| status                                                            | enum `PENDING_PAYMENT`/`PLACED`/`CONFIRMED`/`PACKING`/`SHIPPING`/`DELIVERED`/`COMPLETED`/`CANCELLED`/`RETURNED_TO_SENDER` | NN                                                                            | `business/05` §1                                                                                      |
| payment_method                                                    | enum `cod`/`online`                                                                                                       | NN                                                                            | BR-PAY-01                                                                                             |
| contact_name, contact_phone                                       | text                                                                                                                      | NN                                                                            | IX `contact_phone` (tra cứu US-401)                                                                   |
| contact_email                                                     | citext                                                                                                                    | IX                                                                            | có thể null ở dữ liệu lịch sử; đơn mới dùng email Tài khoản                                           |
| locale                                                            | enum `vi`/`en`                                                                                                            | NN                                                                            | BR-NTF-02                                                                                             |
| shipping_province_code, shipping_ward_code                        | text                                                                                                                      | NN                                                                            | BR-ORD-04; không FK: đơn cũ có mã ngoài danh mục (`LEGACY`), Tính thử kiểm ở service                  |
| shipping_street, shipping_recipient, shipping_phone               | text                                                                                                                      | NN                                                                            | snapshot, không tham chiếu sổ địa chỉ                                                                 |
| subtotal                                                          | bigint                                                                                                                    | NN                                                                            |                                                                                                       |
| discount_amount                                                   | bigint                                                                                                                    | NN, default 0                                                                 |                                                                                                       |
| shipping_fee                                                      | bigint                                                                                                                    | NN                                                                            | 0 nếu miễn phí ship (BR-SHP-03)                                                                       |
| total                                                             | bigint                                                                                                                    | NN, CHECK > 0                                                                 | BR-ORD-01, BR-ORD-09                                                                                  |
| total_weight_grams                                                | int                                                                                                                       | NN                                                                            |                                                                                                       |
| invoice_info                                                      | jsonb                                                                                                                     |                                                                               | tên công ty, MST, địa chỉ, email (`business/06` §3)                                                   |
| placed_at, confirmed_at, delivered_at, completed_at, cancelled_at | timestamptz                                                                                                               |                                                                               |                                                                                                       |
| cancel_reason                                                     | text                                                                                                                      |                                                                               | bắt buộc nếu Staff huỷ                                                                                |
| cancelled_by                                                      | enum `buyer`/`staff`/`system`                                                                                             |                                                                               |                                                                                                       |
| goods_at_cancel                                                   | enum `NOT_LEFT_WAREHOUSE`/`LOST_OR_DAMAGED`                                                                               | CHECK chỉ khi `CANCELLED`                                                     | T14: hàng chưa rời Kho (chờ nhập lại, `POST /admin/orders/:id/restock`) hay mất/hư; null với đơn khác |
| restocked_at                                                      | timestamptz                                                                                                               | CHECK chỉ khi `RETURNED_TO_SENDER`, hoặc `CANCELLED` với `NOT_LEFT_WAREHOUSE` | lúc Quản lý shop xác nhận hàng về Kho và cộng tồn (US-607, Ticket 34); null = chưa nhập lại           |
| anonymized_at                                                     | timestamptz                                                                                                               |                                                                               | CMP-05                                                                                                |
| created_at, updated_at                                            | timestamptz                                                                                                               | NN                                                                            |                                                                                                       |

CHECK `total = subtotal - discount_amount + shipping_fee`. IX `(status, created_at DESC)`, `(user_id, created_at DESC)`, `(status, delivered_at)` cho job T13, `(status, created_at) WHERE status = 'PENDING_PAYMENT'` cho job T4, `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'` cho BR-ORD-11. CHECK `goods_at_cancel` chỉ có ở đơn `CANCELLED`.

Sửa thông tin giao hàng (BR-ORD-10): Staff sửa được `contact_name`, `contact_phone` và địa chỉ chi tiết (cột hiện có: `shipping_address`) trước Bàn giao; `shipping_province_code`, `shipping_ward_code`, Dòng đơn hàng và tiền không đổi. Không có cột lịch sử riêng: mỗi lần sửa ghi một dòng `audit_logs` (`action = order.contact-update`, `before`/`after` chỉ gồm trường đổi). `contact_phone` luôn là số hiện tại; lượt dùng Voucher đếm theo `voucher_usages.phone` chụp lúc đặt (BR-VCH-07).

Lịch sử Hoàn hàng COD (BR-ORD-11): chi tiết đơn back-office đếm `COUNT(*) FROM orders WHERE contact_phone = $phone AND status = 'RETURNED_TO_SENDER' AND id <> $orderId`, theo số liên hệ hiện tại của các đơn. Partial IX `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'` cho phép đếm này; `status` phải là hằng trong SQL thì PostgreSQL mới dùng được index.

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

#### `order_status_histories`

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

| Cột                    | Kiểu                                                                                                                | Ràng buộc                | Ghi chú                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| id                     | uuid                                                                                                                | PK                       |                                                       |
| order_id               | uuid                                                                                                                | FK → orders RESTRICT, NN |                                                       |
| type                   | enum `shipping_fee_fallback`/`amount_mismatch`/`unexpected_payment`/`shipment_creation_failed`/`shipment_exception` | NN                       | BR-SHP-02, BR-PAY-04, BR-PAY-05, BR-SHP-05, BR-SHP-08 |
| details                | jsonb                                                                                                               |                          |                                                       |
| resolved_at            | timestamptz                                                                                                         |                          |                                                       |
| resolved_by            | uuid                                                                                                                | FK → users               |                                                       |
| created_at, updated_at | timestamptz                                                                                                         | NN                       |                                                       |

Partial IX `(created_at) WHERE resolved_at IS NULL` cho danh sách cần xử lý. `details` không chứa dữ liệu cá nhân: `shipment_creation_failed` ghi `{ error }` (lỗi GHN), thêm `reason: ghn_ward_unmapped` khi có thể do phường chưa ánh xạ (US-1004), `shipment_exception` ghi `{ ghnStatus }` hoặc `{ reason }` (`created_for_cancelled_order`, `ghn_cancel_refused`), `shipping_fee_fallback` ghi `{ shippingFee }` (VND).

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

Khoản thu COD (`business/05` T2, T7, T9, T11). Đổi trạng thái chỉ từ `pending` (`UPDATE … WHERE status = 'pending'`), nên huỷ hoặc thu đồng thời chỉ đổi một lần.

| Cột          | Kiểu                                   | Ràng buộc                                            | Ghi chú                     |
| ------------ | -------------------------------------- | ---------------------------------------------------- | --------------------------- |
| id           | uuid                                   | PK                                                   |                             |
| order_id     | uuid                                   | FK → orders RESTRICT, UK, NN                         |                             |
| amount       | bigint                                 | NN, CHECK `>= 0`                                     | = Tổng tiền đơn (BR-SHP-07) |
| status       | enum `pending`/`collected`/`cancelled` | NN, default `pending`                                |                             |
| collected_at | timestamptz                            | CHECK có giá trị khi và chỉ khi `status = collected` | giờ ghi nhận đã thu (T11)   |
| created_at   | timestamptz                            | NN                                                   |                             |
| updated_at   | timestamptz                            | NN                                                   |                             |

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
| created_at, updated_at  | timestamptz                                                                                          | NN                            |                                                                                                    |

CHECK đúng một trong `payment_id`/`cod_collection_id`. CHECK khi `status = 'refunded'`: có `payment_id` thì `gateway_refund_ref` NN; có `cod_collection_id` thì `bank_transfer_ref` và `receiving_account_last4` NN. **Không có cột số tài khoản ngân hàng đầy đủ** và không lưu tên chủ tài khoản (ADR 0018). CHECK `reason = return_accepted` khi và chỉ khi có `return_id`; `cod_collection_id` chỉ đi với `return_accepted` (BR-REF-04.1). UK `(payment_id, reason, return_id)` (NULLS NOT DISTINCT) `WHERE payment_id IS NOT NULL` → một thao tác một yêu cầu (BR-REF-06); đơn COD dùng UK `(cod_collection_id, reason, return_id)` (NULLS NOT DISTINCT) `WHERE cod_collection_id IS NOT NULL`. Phải partial: không có điều kiện thì hai đơn online khác nhau cùng `(null, order_cancelled, null)` ở UK COD sẽ trùng. IX `(status, created_at DESC)` cho danh sách chờ xử lý. Tổng ≤ số thực nhận: kiểm tra ở service ([04-data-flows.md](04-data-flows.md)).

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
| created_at, updated_at              | timestamptz                                      | NN                           |                                                                                                                           |

Bỏ cột `return_shipping_paid_by`: ai chịu phí ship gửi trả suy ra hoàn toàn từ `reason` (`defective`/`wrong_item` → cửa hàng, `changed_mind` → Người mua, BR-RET-06), và phí này xử lý ngoài hệ thống, không cộng vào Hoàn tiền. Lưu cả hai sẽ có hai nguồn sự thật có thể lệch nhau khi Staff sửa lý do.

Điều kiện dòng (BR-RET-03, BR-PRC-04): dòng có Giá khuyến mãi giảm trên 50%, tức `(list_price − unit_price) × 2 > list_price` trên `order_items` (số nguyên, không làm tròn), không được chọn khi `reason = 'changed_mind'`. Kiểm khi tạo yêu cầu và khi sửa lý do sang `changed_mind`: yêu cầu có dòng như vậy thì từ chối (409), không đổi gì.

IX `(order_id)` đủ cho guard T13 (mỗi đơn vài Đổi trả). Đổi trả **đang mở** còn gồm `accepted` có `refunds` `requested` gắn `return_id` (tra qua `refunds`).

#### `return_items`

| Cột                    | Kiểu        | Ràng buộc                     | Ghi chú                                            |
| ---------------------- | ----------- | ----------------------------- | -------------------------------------------------- |
| id                     | uuid        | PK                            |                                                    |
| return_id              | uuid        | FK → returns CASCADE, NN      |                                                    |
| order_item_id          | uuid        | FK → order_items RESTRICT, NN |                                                    |
| quantity_returned      | int         | NN, CHECK > 0                 |                                                    |
| quantity_accepted      | int         | CHECK 0..quantity_returned    | BR-RET-08                                          |
| restock                | boolean     |                               | hàng lỗi = false (BR-INV-08)                       |
| refund_amount          | bigint      |                               | số hoàn của dòng trong lần Đổi trả này (BR-RET-07) |
| created_at, updated_at | timestamptz | NN                            |                                                    |

UK `(return_id, order_item_id)`. Tổng `quantity_accepted` qua mọi lần Đổi trả ≤ `order_items.quantity` (service).

### 4.9. Fulfillment

#### `provinces`, `wards`

Đơn vị hành chính 2 cấp sau 07/2025 (BR-ORD-04).

| Cột                    | Kiểu        | Ràng buộc              | Ghi chú                                              |
| ---------------------- | ----------- | ---------------------- | ---------------------------------------------------- |
| code                   | text        | PK                     | mã hành chính                                        |
| province_code          | text        | FK → provinces, NN, IX | _(chỉ `wards`)_                                      |
| name                   | text        | NN                     |                                                      |
| is_active              | boolean     | NN                     | mặc định `true`; đơn vị bị bỏ thì `false`, không xoá |
| created_at, updated_at | timestamptz | NN                     |                                                      |

Dữ liệu nạp bằng migration sinh từ `prisma/administrative-units/` ([Ticket 127](../../supporting/plan/tasks/done/127-administrative-units-api.md)), không bằng seed. FK `wards.province_code` là RESTRICT.

#### `ghn_ward_mappings`

US-1004, [fulfillment.md](modules/fulfillment.md#102-địa-chỉ-2-cấp-và-ánh-xạ-sang-ghn) §10.2. Có từ migration `20261228090000_ghn_ward_mappings` (Ticket 129). Địa chỉ 2 cấp, không có quận.

| Cột                              | Kiểu        | Ràng buộc               | Ghi chú                                             |
| -------------------------------- | ----------- | ----------------------- | --------------------------------------------------- |
| ward_code                        | text        | PK, FK → wards RESTRICT |                                                     |
| ghn_province_id, ghn_ward_id     | int         | NN, CHECK > 0           | `_id` của danh mục GHN v3                           |
| ghn_province_name, ghn_ward_name | text        | NN                      | nguyên văn của GHN, gửi khi tạo Vận đơn             |
| verified_by                      | uuid        | FK → users RESTRICT, IX | Admin xác nhận; null khi lệnh đồng bộ khớp theo tên |
| created_at, updated_at           | timestamptz | NN                      |                                                     |

#### `shipments`

| Cột                    | Kiểu                                                                                                                                            | Ràng buộc                    | Ghi chú                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------- |
| id                     | uuid                                                                                                                                            | PK                           |                                                                                                    |
| order_id               | uuid                                                                                                                                            | FK → orders RESTRICT, UK, NN | bàn giao lại dùng lại Vận đơn (BR-SHP-05)                                                          |
| ghn_order_code         | text                                                                                                                                            | UK                           | null tới khi GHN tạo xong                                                                          |
| status                 | enum `creating`/`creation_unknown`/`created`/`creation_failed`/`picked`/`delivering`/`delivered`/`returning`/`returned`/`exception`/`cancelled` | NN                           | `creation_unknown`: gọi GHN tạo bị timeout, chưa biết kết quả — Đối soát chốt (`business/05` §4.5) |
| cod_amount             | bigint                                                                                                                                          | NN                           | BR-SHP-07                                                                                          |
| carrier_fee            | bigint                                                                                                                                          |                              | Cước vận chuyển cửa hàng trả (BR-SHP-03)                                                           |
| last_error             | text                                                                                                                                            |                              | lỗi tạo/huỷ gần nhất                                                                               |
| last_event_at          | timestamptz                                                                                                                                     |                              | sắp thứ tự sự kiện ([04-data-flows.md](04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) §9.3)  |
| poll_attempts          | int                                                                                                                                             | NN, default 0                | số lần Đối soát lỗi tạm thời liên tiếp; tới 10 thì ngừng tra Vận đơn này                           |
| next_poll_at           | timestamptz                                                                                                                                     |                              | lần Đối soát kế tiếp khi đang backoff; null = tra ở lượt kế                                        |
| handed_over_by         | uuid                                                                                                                                            | FK → users                   |                                                                                                    |
| created_at, updated_at | timestamptz                                                                                                                                     | NN                           |                                                                                                    |

IX `(status, updated_at)` cho Đối soát 15 phút. Không lưu payload gửi GHN (`creation_input`): chứa dữ liệu cá nhân mà thời hạn lưu chưa chốt; gửi lại dựng lại từ bản chụp đơn. CHECK `shipments_cod_amount_ck`, `shipments_carrier_fee_ck` (không âm), `shipments_ghn_order_code_ck` (ngoài `creating`/`creation_unknown`/`creation_failed` phải có `ghn_order_code`). `carrier_fee` lấy từ `total_fee` GHN trả khi tạo. CHECK `shipments_poll_attempts_ck` (`poll_attempts >= 0`); backoff Đối soát: [modules/fulfillment.md §10.1](modules/fulfillment.md#101-các-api-dùng).

#### `shipment_events`

Inbox thô sự kiện GHN.

| Cột                    | Kiểu                            | Ràng buộc                   | Ghi chú                                                                                                     |
| ---------------------- | ------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| id                     | uuid                            | PK                          |                                                                                                             |
| shipment_id            | uuid                            | FK → shipments RESTRICT, NN |                                                                                                             |
| source                 | enum `webhook`/`reconciliation` | NN                          | BR-SHP-06                                                                                                   |
| dedup_key              | text                            | NN                          | UK `(shipment_id, dedup_key)`; `<ghn_status>@<occurred_at ISO>`                                             |
| ghn_status             | text                            | NN                          |                                                                                                             |
| occurred_at            | timestamptz                     | NN                          |                                                                                                             |
| raw_payload            | jsonb                           | NN                          | chỉ `OrderCode`, `ClientOrderCode`, `Type`, `Status`, `Time`, `Reason`, `ReasonCode`; không dữ liệu cá nhân |
| applied_at             | timestamptz                     |                             | null = đang giữ chờ áp dụng (`business/05` §4.2)                                                            |
| attempts               | int                             | NN, default 0               |                                                                                                             |
| next_attempt_at        | timestamptz                     |                             | lần thử áp dụng lại kế tiếp                                                                                 |
| created_at, updated_at | timestamptz                     | NN                          |                                                                                                             |

Partial IX `shipment_events_pending_next_attempt_at_idx` `(next_attempt_at) WHERE applied_at IS NULL` cho job áp dụng sự kiện. CHECK `shipment_events_attempts_ck` (`attempts >= 0`).

### 4.10. Notifications

#### `outbox_events`

ADR 0003, ADR 0007, [04-data-flows.md](04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện) §10.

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

Đã có từ migration `20261223100000_outbox_events` ([Ticket 125](../../supporting/plan/tasks/done/125-transactional-outbox.md)): enum Prisma `OutboxEventStatus` viết hoa (`PENDING`, `ENQUEUED`, `DONE`, `FAILED`) như các enum khác; `attempts` default 0; partial IX `outbox_events_due_idx` viết tay trong migration; thêm IX `(status, processed_at)` cho job dọn dòng `DONE`. Với dòng `ENQUEUED`, `next_attempt_at` là hạn kiểm dòng kẹt.

#### `email_logs`

[notifications.md](modules/notifications.md#102-nhật-ký-email-email_logs) §10.2.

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

| Cột            | Kiểu                                     | Ràng buộc            | Ghi chú                                                       |
| -------------- | ---------------------------------------- | -------------------- | ------------------------------------------------------------- |
| id             | uuid                                     | PK                   |                                                               |
| user_id        | uuid                                     | FK → users RESTRICT  |                                                               |
| order_id       | uuid                                     | FK → orders RESTRICT | chỉ giữ bằng chứng checkout lịch sử; không ghi mới ở checkout |
| purpose        | enum `data_processing`/`marketing_email` | NN                   |                                                               |
| granted        | boolean                                  | NN                   |                                                               |
| policy_version | text                                     | NN                   |                                                               |
| channel        | enum `signup`/`checkout`/`account`       | NN                   | `checkout` chỉ để bảo toàn bằng chứng lịch sử                 |
| ip_hmac        | text                                     |                      |                                                               |
| created_at     | timestamptz                              | NN                   |                                                               |

CHECK ít nhất một trong `user_id`/`order_id`. Dòng mới gắn với Tài khoản và chỉ ghi qua `signup` hoặc `account`; không xin đồng ý ở checkout (CMP-01, ADR 0027). `order_id` chỉ giữ bằng chứng lịch sử, không dùng cho luồng mới; kênh `checkout` đã bỏ (Ticket 105, migration `20261221130000_account_only_checkout`, chưa từng có dòng nào). Chỉ thêm, không sửa — đổi ý là một dòng mới (CMP-02, CMP-03). `policy_version` là `PRIVACY_POLICY_VERSION` đang hiệu lực lúc Backend ghi (ADR 0030), không tự gán lại sau đó. 103 triển khai bảng/interface do compliance sở hữu; 98/112 dùng lại. Bù đồng ý sau khi kiểm link/Google dùng `channel=account`, đăng ký mới dùng `signup` (ADR 0026).

Đã có từ Ticket 103 (migration `20261209130000_consents`): enum Prisma `ConsentPurpose` (`DATA_PROCESSING`, `MARKETING_EMAIL`) và `ConsentChannel` (`SIGNUP`, `ACCOUNT`; `CHECKOUT` bỏ ở Ticket 105) viết hoa như các enum khác; CHECK `consents_subject_check`; index `(user_id, purpose, created_at DESC)` để đọc quyết định mới nhất và `(order_id)`. Chưa ghi `ip_hmac` (luôn `null`, chưa có secret HMAC). Bằng chứng còn hiệu lực là dòng mới nhất của mục đích đó (`created_at DESC, id DESC`) có `granted=true`.

Lựa chọn email marketing (CMP-03, Ticket 112) chỉ lưu ở đây, dòng `marketing_email`: `users` không có cột cờ marketing. Lựa chọn hiện tại là dòng mới nhất; chưa có dòng nào nghĩa là Khách hàng chưa chọn.

#### `data_erasure_requests`

CMP-05, CMP-06, US-1101.

| Cột              | Kiểu                                                           | Ràng buộc               | Ghi chú                                            |
| ---------------- | -------------------------------------------------------------- | ----------------------- | -------------------------------------------------- |
| id               | uuid                                                           | PK                      |                                                    |
| subject          | enum `account`/`legacy_orders`                                 | NN                      | chủ thể của yêu cầu                                |
| user_id          | uuid                                                           | FK → users RESTRICT, IX | chỉ có khi `subject = account`                     |
| channel          | text                                                           |                         | kênh tiếp nhận yêu cầu                             |
| status           | enum `received`/`verified`/`processing`/`completed`/`rejected` | NN                      |                                                    |
| steps            | jsonb                                                          | NN                      | trạng thái từng bước ẩn danh theo module, lỗi cuối |
| verified_by      | uuid                                                           | FK → users, IX          |                                                    |
| rejection_reason | text                                                           |                         | lý do bắt buộc khi từ chối; audit cùng sự kiện     |
| received_at      | timestamptz                                                    | NN                      |                                                    |
| completed_at     | timestamptz                                                    |                         | chỉ khi mọi bước thành công                        |

`user_id` chỉ có giá trị khi `subject = account`. Với `subject = legacy_orders`, Staff ghi nhận từng Đơn hàng đã xác minh trong bảng nối dưới; không gom theo số điện thoại và không gán chủ Tài khoản.

CHECK `(status <> 'rejected' OR rejection_reason IS NOT NULL)`; CHECK `((subject = 'account') = (user_id IS NOT NULL))`.

#### `data_erasure_request_orders`

Liên kết một yêu cầu hỗ trợ đã xác minh với từng Đơn hàng lịch sử chưa gắn Tài khoản (CMP-05.9). Bảng thuộc `administration`.

| Cột                    | Kiểu        | Ràng buộc                               | Ghi chú                                        |
| ---------------------- | ----------- | --------------------------------------- | ---------------------------------------------- |
| request_id             | uuid        | FK → data_erasure_requests RESTRICT, NN |                                                |
| order_id               | uuid        | FK → orders RESTRICT, NN, IX            | không xoá Đơn hàng kế toán                     |
| order_code_matched     | boolean     | NN, CHECK = true                        | mã đơn khớp                                    |
| order_phone_matched    | boolean     | NN, CHECK = true                        | số điện thoại lúc đặt khớp                     |
| private_detail_type    | text        | NN                                      | loại chi tiết không công khai đã đối chiếu     |
| private_detail_matched | boolean     | NN, CHECK = true                        | chi tiết đối chiếu khớp; không lưu giá trị thô |
| verified_by            | uuid        | FK → users RESTRICT, NN, IX             | Staff xác minh hồ sơ này                       |
| verified_at            | timestamptz | NN                                      | thời điểm xác minh                             |
| created_at             | timestamptz | NN                                      |                                                |

PK `(request_id, order_id)`. Một yêu cầu có thể bao phủ nhiều Đơn hàng sau khi xác minh từng hồ sơ; không suy luận phạm vi chỉ từ số điện thoại.

#### `data_access_logs`

CMP-07, US-1102. Không ghi khi chỉ mở danh sách đơn. Có từ Ticket 116; enum Prisma `DataAccessAction` (`VIEW_CUSTOMER`/`VIEW_ORDER`/`SEARCH_BY_PHONE`). `subject_user_id`, `order_id` FK RESTRICT.

| Cột             | Kiểu                                                | Ràng buộc                   | Ghi chú                     |
| --------------- | --------------------------------------------------- | --------------------------- | --------------------------- |
| id              | uuid                                                | PK                          |                             |
| staff_user_id   | uuid                                                | FK → users RESTRICT, NN, IX |                             |
| action          | enum `view_customer`/`view_order`/`search_by_phone` | NN                          |                             |
| subject_user_id | uuid                                                | FK → users, IX              |                             |
| order_id        | uuid                                                | FK → orders, IX             |                             |
| query_hmac      | text                                                |                             | SĐT tìm kiếm, không lưu thô |
| ip_hmac         | text                                                |                             |                             |
| created_at      | timestamptz                                         | NN, IX                      |                             |

### 4.12. Admin-config

#### `settings`

US-1002. Giá trị cấu hình được: hạn mức COD (BR-PAY-06), Phí ship dự phòng, ngưỡng miễn phí ship (BR-SHP-04). Kích thước gói mặc định (BR-SHP-01) là biến môi trường `GHN_PACKAGE_SIZE_CM` ([12-configuration.md](./12-configuration.md)). Các thời hạn cố định (15/10/7 phút, 7 ngày) **không** nằm ở đây (BR-INV-05).

| Cột        | Kiểu        | Ràng buộc                           | Ghi chú                     |
| ---------- | ----------- | ----------------------------------- | --------------------------- |
| key        | text        | PK                                  | ví dụ `cod.max_order_total` |
| value      | jsonb       | NN                                  | số nguyên VND               |
| updated_by | uuid        | FK → users (RESTRICT), IX, nullable | `null` cho dòng mặc định    |
| updated_at | timestamptz | NN                                  | thay đổi ghi `audit_logs`   |

Đã có từ migration `20261222130000_settings` (Ticket 89) với ba key `shipping.fallback_fee`, `shipping.free_threshold`, `cod.max_order_total`. Thiếu dòng thì service dùng giá trị mặc định; dòng tạo khi Admin sửa lần đầu.

---

### 4.13. Hạ tầng dùng chung

#### `idempotency_keys`

Hạ tầng dùng chung ([01-system.md](01-system.md#7-quyền-sở-hữu-dữ-liệu) §7), không thuộc riêng module nào.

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

Chi tiết cơ chế (transaction, khoá, thứ tự khoá, cuộc đua thanh toán–hết hạn) ở [`architecture/04-data-flows.md`](04-data-flows.md). Tóm tắt những gì database tự đảm bảo:

### 5.1. CHECK

- `inventory_levels`: `on_hand >= 0`. `inventory_reservations.quantity > 0`.
- `cart_items.quantity BETWEEN 1 AND 10`; số lượng ở mọi bảng dòng `> 0`.
- `orders.total > 0` và `total = subtotal - discount_amount + shipping_fee`.
- `order_items.voucher_discount BETWEEN 0 AND line_total`.
- `products.bespoke_price_from > 0` và `products.weight_grams > 0` khi có giá trị.
- `carts.user_id` luôn có giá trị; `refunds`: đúng một nguồn tiền.

### 5.2. Unique một phần và exclusion

| Ràng buộc                                                                                                                                                                      | Mục đích                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `carts(user_id) WHERE status = 'active'`                                                                                                                                       | một giỏ active mỗi Tài khoản                   |
| `product_images(product_id, color_id) WHERE is_primary`                                                                                                                        | một ảnh chính mỗi màu                          |
| `product_images_one_primary_shared`: `product_images(product_id) WHERE is_primary AND color_id IS NULL`                                                                        | một ảnh chính cho nhóm ảnh chung               |
| `customer_addresses(user_id) WHERE is_default`                                                                                                                                 | một địa chỉ mặc định                           |
| `inventory_reservations(order_id, variant_id) WHERE status = 'active'`                                                                                                         | không giữ trùng                                |
| `sale_prices` EXCLUDE theo khoảng thời gian                                                                                                                                    | BR-PRC-02                                      |
| `refunds(payment_id, reason, return_id) WHERE payment_id IS NOT NULL`, `refunds(cod_collection_id, reason, return_id) WHERE cod_collection_id IS NOT NULL`, NULLS NOT DISTINCT | một thao tác một yêu cầu Hoàn tiền (BR-REF-06) |
| `payment_notifications(gateway, dedup_key)`, `shipment_events(shipment_id, dedup_key)`                                                                                         | xử lý thông báo một lần (BR-PAY-03)            |
| `idempotency_keys(scope, key)`                                                                                                                                                 | retry không tạo đơn/link trùng                 |
| `email_logs(outbox_event_id, template)`                                                                                                                                        | chống gửi trùng một email cho một sự kiện      |

### 5.3. Bất biến kiểm tra ở service (trong transaction có khoá)

Tổng Hoàn tiền ≤ số thực nhận (BR-REF-06); lượt Voucher (BR-VCH-04, BR-VCH-07); Giá khuyến mãi < Giá bán (BR-PRC-05); chuyển trạng thái Đơn hợp lệ (`business/05` §3); điều chỉnh giảm Tồn kho ≤ Số lượng bán được (BR-INV-11); chống vòng lặp cây Danh mục.

---

## 6. Retention & cleanup

Thời hạn theo [`business/06-compliance.md`](../business/06-compliance.md) §5; job ở [`architecture/04-data-flows.md`](04-data-flows.md#12-job-định-kỳ) §12.

| Bảng                                                       | Xử lý                                                                                          |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `outbox_events`                                            | xoá dòng `done` sau 90 ngày                                                                    |
| `email_logs`                                               | sau 90 ngày đặt `recipient`, `amount` = null, giữ dòng                                         |
| `refresh_tokens`                                           | xoá dòng hết hạn/đã dùng (job định kỳ); không áp dụng cho lịch sử `auth_email_tokens` (103/97) |
| `checkout_quotes`                                          | xoá dòng hết hạn không gắn đơn                                                                 |
| `idempotency_keys`                                         | xoá sau `expires_at`                                                                           |
| `carts`                                                    | TTL chưa được business quy định; không tự hết hạn/xoá cho tới khi có quyết định                |
| `payment_notifications.raw_payload`, địa chỉ trên `orders` | **[Cần xác minh trước go-live]**, chỉ ẩn danh khi có Yêu cầu xoá dữ liệu                       |
| `users`, `orders`, `customer_addresses`, `consents`        | ẩn danh theo CMP-05, không xoá dòng                                                            |

## 7. Schema hiện tại khác mục tiêu

Các mục §1–§6 là schema mục tiêu. Nguồn schema hiện tại: `prisma/schema/*.prisma` (cách chia file: [prisma-conventions.md §1](../conventions/prisma-conventions.md#1-vị-trí-file)) và `prisma/migrations/`. Không khẳng định migration nào đã chạy ở môi trường cụ thể. Chỗ khác mục tiêu:

- `inventories` một dòng mỗi Biến thể (`quantity`), chưa có Kho. `inventory_reservations` có từ migration `20261222160000_inventory_reservations` ([Ticket 88](../../supporting/plan/tasks/done/88-inventory-reservation-rows.md)): chưa có `warehouse_id`, `quantity` CHECK `inventory_reservations_quantity_ck`, partial UK `inventory_reservations_one_active_per_order_variant`, FK `orders`/`product_variants` RESTRICT. Cột `inventories.reserved_quantity` và `inventory_movements.before_reserved`/`after_reserved` đã bỏ. Kiểm kê là `inventory_stock_counts`.
- Mọi số tiền (`ProductVariant.price`, `SalePrice.price`, `Voucher.value`, `Order.*`, `OrderItem.*`, `CheckoutQuote.*`, `Payment.amount_*`) là `BigInt` VND.
- `Cart.userId` NOT NULL: migration `20261221120000_account_only_carts` (Ticket 105) xoá giỏ vãng lai, bỏ `session_id`, `expires_at`, `carts_owner_check` và giá trị `MERGED`. `Order.userId` và `CheckoutQuote.userId` vẫn nullable để giữ Đơn hàng lịch sử chưa gắn và Tính thử của chúng; Tính thử mới bị CHECK `checkout_quotes_user_required` (`NOT VALID`) chặn khi thiếu chủ, Đơn hàng mới gắn Tài khoản ở use case. Không gán chủ cho dữ liệu cũ.
- Mã đơn là `orders.order_number`, không phải `orders.code`.
- Auth: không còn `Role`, `RolePermission`, `UserRole` (bảng `roles`, `role_permissions`, `user_roles` đã xoá ở migration `20261209100000_drop_custom_roles`, Ticket 94); Vai trò của Tài khoản nội bộ là `users.role`. `auth_email_tokens` đã có (Ticket 96); `password_reset_tokens`/`email_verification_tokens` cũ đã xoá ở migration `20261209140000_drop_legacy_auth_tokens` (Ticket 103); `users.password_hash`, `users.phone` đã nullable và có `UserStatus.PENDING`. Liên kết Google còn theo cách cũ, chưa có `user_auth_providers` (chi tiết: [modules/auth.md §10](modules/auth.md#10-hiện-trạng-triển-khai-as-built)). `User.email` là `varchar(255)` unique, không phải `citext`. `users` không có cột khoá đăng nhập, khớp mục tiêu (đã xoá `failed_login_count`, `failed_login_started_at`, `locked_until`, `lock_cycles_24h`, `lock_cycles_started_at` ở migration `20261209090000_drop_login_lockout`).
- `order_status_histories` và `voucher_usages.released_at` có từ migration `20261221140000_order_status_history_and_voucher_release` (Ticket 30); `voucher_usages` chưa có UK `order_id` và hai IX `WHERE released_at IS NULL` của mục tiêu (đếm lượt lọc `released_at IS NULL` bằng index thường).
- `returns`, `return_items`, `refunds`, `orders.restocked_at`, `inventory_movements.return_id` có từ migration `20270101150000_returns_refunds` (Ticket 34): enum Prisma `ReturnStatus`, `ReturnChannel`, `ReturnReason`, `RefundReason`, `RefundStatus` viết hoa như các enum khác; CHECK `refunds_*_ck`, `return_items_*_ck`, `orders_restocked_at_ck`; UK partial `refunds_payment_operation_key`, `refunds_cod_collection_operation_key`.
- `cod_collections` có từ migration `20261223110000_cod_collections` ([Ticket 126](../../supporting/plan/tasks/done/126-cod-receivables.md)): enum Prisma `CodCollectionStatus` viết hoa (`PENDING`/`COLLECTED`/`CANCELLED`) như các enum khác; CHECK `cod_collections_amount_ck`, `cod_collections_collected_at_ck`. Migration tạo khoản thu cho đơn COD đã có: chưa ở trạng thái cuối → `PENDING`, `CANCELLED` → `CANCELLED`, `COMPLETED`/`RETURNED_TO_SENDER` không tạo.
- `provinces`, `wards` có từ migration `20261224090000_administrative_units`, dữ liệu từ `20261224090100_administrative_units_data` ([Ticket 127](../../supporting/plan/tasks/done/127-administrative-units-api.md)).
- `order_flags` và `shipments` có từ migration `20261224120000_order_flags_shipments` (Ticket 32): enum Prisma `OrderFlagType`, `ShipmentStatus` viết hoa như các enum khác; partial IX `order_flags_open_created_at_idx`; CHECK của `shipments` như §4.9. `ghn_ward_mappings` có từ Ticket 129 (§4.9).
- `shipment_events`, `shipments.poll_attempts`, `shipments.next_poll_at` và `orders.delivered_at` có từ migration `20261224150000_shipment_events` (Ticket 128): enum Prisma `ShipmentEventSource` viết hoa (`WEBHOOK`/`RECONCILIATION`) như các enum khác; partial IX và CHECK như §4.9. `orders.delivered_at` do T11 ghi.
- `orders.completed_at` (T13), `orders.goods_at_cancel` (T14, enum Prisma `GoodsAtCancel`, CHECK `orders_goods_at_cancel_ck`), IX `orders_status_delivered_at_idx` và partial IX `orders_returned_to_sender_contact_phone_idx` (BR-ORD-11) có từ migration `20270101090000_staff_order_operations` (Ticket 33). Đơn `COMPLETED` có trước migration giữ `completed_at` null.
- Chưa có bảng: `warehouses`, `product_sales_stats`, `data_erasure_requests`, `data_erasure_request_orders`, `email_logs`.
