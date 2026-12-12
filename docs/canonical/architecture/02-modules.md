# 02. Module và ranh giới

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). §4 ghi một cây `src/`, đánh dấu nhánh chưa có; không tạo thư mục placeholder cho phần chưa triển khai. Quy ước đặt tên và cấu trúc file: [`../convention/`](../conventions/).

## 1. Danh sách module mục tiêu

Module phẳng, mỗi module một seam nghiệp vụ, tên theo [GLOSSARY](../../../GLOSSARY.md). Nhóm **Catalog / Operations / Administration** chỉ là nhóm logic (tên nhóm trong `Permission` enum, tag Swagger, menu CMS), không phải thư mục.

Danh sách dưới đây mô tả module nghiệp vụ của kiến trúc mục tiêu. Hiện source đã triển khai `auth`, `user-profile`, `catalog` (gồm `category`, `product`, `product-option`, `pricing`), `voucher`, `cart`, `inventory`, `checkout` (phần đặt đơn COD của `ordering`) và `payment` (chưa có route HTTP); các module còn lại là định hướng, chưa phải thư mục cần tạo (§4).

| Nhóm           | Module            | Trách nhiệm                                                                                                                                                          | Nghiệp vụ                                                                                                                                                                             |
| -------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administration | `auth`            | Xác thực và phân quyền cho cả storefront lẫn back-office (một bộ `/auth/*`): đăng ký, đăng nhập, Google, Phiên đăng nhập, token email, đổi mật khẩu; Vai trò, Quyền  | E5, US-1001, ADR 0005, ADR 0023 — [modules/auth.md](./modules/auth.md)                                                                                                                |
| Administration | `user-profile`    | Thông tin cá nhân của Tài khoản: Hồ sơ (`/me`), sổ địa chỉ, Admin quản lý Quản lý shop, Quản lý shop/Admin xem và khoá Khách hàng                                    | E5, US-1001, US-1301, ADR 0023 — [modules/user-profile.md](./modules/user-profile.md)                                                                                                 |
| Catalog        | `catalog`         | Danh mục nhiều cấp, Sản phẩm, Biến thể size×màu, Size, Màu, ảnh theo màu, tìm kiếm/lọc, Giá khuyến mãi (`pricing/`)                                                  | BR-CAT-_, BR-PRC-_, E1, E8, ADR 0001 — [modules/catalog.md](./modules/catalog.md), [modules/pricing.md](./modules/pricing.md)                                                         |
| Catalog        | `voucher`         | Voucher, điều kiện áp dụng, Lượt dùng Voucher                                                                                                                        | BR-VCH-*, E9 — [modules/pricing.md](./modules/pricing.md)                                                                                                                             |
| Catalog        | `media`           | Upload/xoá ảnh qua `infrastructure/storage`                                                                                                                          | BR-CAT-05                                                                                                                                                                             |
| Operations     | `cart`            | Giỏ hàng server-side của Khách hàng đã đăng nhập                                                                                                                     | BR-CRT-01, BR-CRT-04–06, E2, ADR 0009, ADR 0027 — [modules/cart.md](./modules/cart.md)                                                                                                |
| Operations     | `inventory`       | Tồn kho theo Biến thể × Kho, Giữ hàng, Hàng chờ xuất, nhập/điều chỉnh, Kiểm kê, sổ biến động                                                                         | BR-INV-*, E7, ADR 0003, ADR 0010 — [modules/inventory.md](./modules/inventory.md)                                                                                                     |
| Operations     | `ordering`        | Tính thử, checkout của Khách hàng, phân bổ Voucher vào dòng đơn, Đơn hàng, state machine, huỷ, Cờ cần xử lý                                                          | BR-ORD-*, E3, E4, E6, ADR 0012–0013, ADR 0027 — [modules/ordering.md](./modules/ordering.md)                                                                                          |
| Operations     | `payment`         | Thanh toán COD/online, IPN inbox, Đối soát; adapter VNPay/MoMo ở `modules/payment/infrastructure`; `checkout` điều phối                                              | BR-PAY-*, ADR 0004 — [modules/payments.md](./modules/payments.md)                                                                                                                     |
| Operations     | `fulfillment`     | Phí ship, Vận đơn GHN, webhook và đối soát trạng thái giao, ánh xạ địa chỉ                                                                                           | BR-SHP-*, US-1004 — [modules/fulfillment.md](./modules/fulfillment.md)                                                                                                                |
| Operations     | `returns-refunds` | Đổi trả, Yêu cầu Hoàn tiền, ghi nhận Hoàn tiền thủ công                                                                                                              | BR-REF-_, BR-RET-_, ADR 0006 — [modules/refunds-returns.md](./modules/refunds-returns.md)                                                                                             |
| Operations     | `notification`    | Email giao dịch theo ngôn ngữ người nhận, EmailLog; consumer của outbox; transport ở `infrastructure/mail`                                                           | BR-NTF-* — [modules/notifications.md](./modules/notifications.md)                                                                                                                     |
| Administration | `administration`  | `settings/` cấu hình vận hành; `audit/` đọc audit log; `compliance/` đồng ý xử lý dữ liệu, yêu cầu xoá, lịch sử truy cập; `reporting/` doanh thu, bán chạy, xuất đơn | US-1002, US-1003, BR-REV-*, [06-compliance.md](../business/06-compliance.md) — [modules/admin-config.md](./modules/admin-config.md), [modules/compliance.md](./modules/compliance.md) |

Hạ tầng dùng chung (không phải module nghiệp vụ): `config`, `common` (pagination, Swagger, utils, validation), `http` (filter, middleware của HTTP pipeline), `security` (authentication, authorization), và `infrastructure/` (database, audit, mail, observability, storage cùng các adapter kỹ thuật khác).

## 2. Quyền sở hữu dữ liệu

Chỉ module sở hữu được **ghi** vào bảng của nó; module khác gọi service public của module đó. Đọc chéo cho mục đích hiển thị được phép qua service, không truy vấn thẳng bảng của module khác. Bảng nào thuộc module nào: [11-database.md §1](./11-database.md#1-tổng-quan) (nguồn duy nhất). Cách chia file Prisma theo [prisma-conventions.md §1](../conventions/prisma-conventions.md#1-vị-trí-file); file Prisma không quyết định quyền sở hữu.

Một use case cần ghi nhiều module (ví dụ checkout: `ordering` + `cart` + `inventory` + `voucher` + `payment`) chạy trong **một transaction** do module điều phối (`ordering`) mở bằng `TransactionRunner.run()`; module điều phối gọi service công khai của từng module khác, các adapter tự nhập vào giao dịch đang mở nên không có `tx` nào đi qua service hay Port, và không module nào ghi bảng của module khác ([module-architecture-conventions.md §6](../conventions/module-architecture-conventions.md#6-transaction), [04-data-consistency.md](./04-data-consistency.md)).

## 3. Quy tắc phụ thuộc

```mermaid
flowchart TB
    ordering --> cart
    ordering --> voucher
    ordering --> inventory
    ordering --> payment
    ordering --> fulfillment
    ordering --> user-profile
    cart --> catalog
    cart --> inventory
    cart --> voucher
    voucher --> catalog
    inventory --> catalog
    returns-refunds --> payment
    returns-refunds --> ordering
    returns-refunds --> inventory
    user-profile --> auth
    administration --> ordering
```

- Phụ thuộc một chiều, không vòng. Khi module dưới cần báo ngược lên (ví dụ `fulfillment` báo đã giao), dùng **domain event** qua outbox — không import ngược ([07-async-events-jobs.md](./07-async-events-jobs.md)). Thanh toán online không cần chiều ngược: `ordering` (module code `checkout`) nhận IPN và tự xác nhận qua `PaymentService` ([modules/payments.md](./modules/payments.md) §1).
- `notification`, `administration` chỉ được gọi tới hoặc lắng nghe event; mặc định không module nghiệp vụ nào phụ thuộc vào chúng để hoàn thành transaction. Ngoại lệ có giới hạn: đọc/ghi Bằng chứng đồng ý của `compliance` qua Port trong transaction đăng ký/kích hoạt (103), Google (98) và thay đổi lựa chọn marketing trong tài khoản (112), theo [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md). Không ghi consent mới ở checkout (ADR 0027). Adapter thuộc compliance và được ghép tại composition root, không import ngược Nest module hoặc mở chiều gọi sang erasure/settings/reporting.
- **Cửa ngõ module là `exports` trong `<module>.module.ts`.** Mỗi module export đúng một service public (`InventoryService`, `VoucherService`, `PaymentService`, `FulfillmentService`, `OrderingService`, `CatalogService`, `AuthService`; `AuthModule` export thêm `PassportModule` cho guard JWT, `UserProfileModule` không export). Service ruột không export. Module khác `imports: [XModule]` và inject service đó, không import file ruột theo đường dẫn. `CategoryModule` là feature module nội bộ của Catalog: `CatalogModule` import module này để sở hữu Category endpoints và composition, không export provider nghiệp vụ ra ngoài Catalog. Category dùng `CategoryCoreModule` cho persistence/Port binding và `AdminCategoryModule` / `StorefrontCategoryModule` cho controllers/providers; chỉ surface mới import Core trực tiếp. Không có file facade riêng.
- Mọi truy cập DB đi qua Persistence Port (`abstract class` làm token); I/O ngoài DB dùng port dùng chung (`src/infrastructure/**/*.port.ts`) hoặc port riêng của module. Thư viện thuần không I/O không cần port. Xem [module-architecture-conventions.md §4](../conventions/module-architecture-conventions.md#4-port-và-di).
- `common/` là tầng dùng chung ít phụ thuộc: không import `http/`, `security/`, `infrastructure/` hoặc `modules/`. `http/` và `security/` được phép dùng `common/` và adapter cần thiết từ `infrastructure/`, nhưng không import `modules/`. `infrastructure/` có thể dùng thành phần dùng chung từ `common/`, không import `modules/`. Hợp đồng `Permission` và `JwtPayload` dùng chung giữa authentication/authorization nằm ở `security/contracts/` để tránh phụ thuộc vòng giữa hai nhánh. `RequestContext` và `AppLogger` thuộc `infrastructure/observability/logging/`; middleware HTTP dùng `RequestContext` nhưng không sở hữu nó.
- `bootstrap/` chỉ lắp ráp cấu hình ứng dụng (ValidationPipe, versioning, Swagger); không đưa implementation HTTP/security vào `bootstrap/`.
- Mọi module (kể cả các feature Catalog) theo một flow: Controller → Application → Port ← Infrastructure Adapter, wiring DI tại file module ([ADR 0015](../adr/0015-one-layered-architecture-for-every-module.md), [module-architecture-conventions.md](../conventions/module-architecture-conventions.md)).

### 3.1 Composition root và Nest feature modules

`CatalogModule` vẫn là composition root bên ngoài cho Catalog và import `CategoryModule` (module duy nhất tách Core/Admin/Storefront Nest module); `AuthModule` và `UserProfileModule` mỗi module một file module; `VoucherModule` tiếp tục là module độc lập. Không tạo `product.module.ts` hoặc Nest feature module con khác chỉ để mỗi folder có một module file.

Chỉ xem xét tách Nest feature module khi có nhu cầu độc lập thực tế về ownership, lifecycle, kiểm thử hoặc export service. Trước khi tách, lập dependency graph giữa các feature, giữ hướng phụ thuộc một chiều, tránh vòng import và chỉ export API mà feature khác cần. Không dùng số file hay số dòng làm ngưỡng tự động.

## 4. Cấu trúc thư mục

Đây là nơi duy nhất mô tả cây `src/` của repo này. Cây dưới gồm cả source đang có và các nhánh dự kiến; nhánh ghi **(chưa có)** chỉ là định hướng, **không tạo trước thư mục hoặc module rỗng**. Chỉ thêm nhánh khi bắt đầu có implementation thực tế. Quy tắc đặt tên, thư mục con, barrel file và alias: [coding-style-conventions.md](../conventions/coding-style-conventions.md). Tên thư mục lớp trong module đang chuyển dần theo [ADR 0024](../adr/0024-plain-names-for-module-layer-folders.md): hiện chỉ `auth` dùng tên mới (`api/`, `services/`, `models/`, `data/`); module khác còn `domain/`, `application/`, `infrastructure/`, `presentation/` ([module-architecture-conventions.md §2.1](../conventions/module-architecture-conventions.md#21-tên-thư-mục-theo-adr-0024-đang-chuyển-dần)).

```text
src/
├── main.ts
├── worker.ts                # (chưa có) outbox dispatcher + BullMQ consumer
├── app.module.ts
├── worker.module.ts         # (chưa có)
├── bootstrap/               # configure-app.ts, openapi.ts
├── config/                  # env.validation.ts
├── common/                  # errors/ pagination/ swagger/ utils/ validation/
├── http/                    # filters/ middleware/ cho HTTP pipeline
├── security/                # contracts/ authentication/ authorization/ dùng toàn app
├── generated/               # generated Prisma Client; ignored by Git
├── infrastructure/
│   ├── database/            # prisma.module, prisma.service, prisma-error.util, TransactionRunner
│   ├── audit/               # ghi audit log trong transaction nghiệp vụ
│   ├── idempotency/
│   ├── mail/                # transport SMTP thuần
│   ├── observability/       # health/ metrics/ logging/
│   ├── storage/             # cloudinary.client
│   ├── shipping/            # (chưa có) GHN adapters
│   ├── outbox/              # (chưa có) outbox persistence and dispatcher
│   └── queue/               # (chưa có) BullMQ/Redis
└── modules/
    ├── auth/                # export AuthService, PassportModule
    ├── user-profile/        # không export
    ├── catalog/             # product/ category/ product-option/ pricing/; export CatalogService
    ├── voucher/             # export VoucherService
    ├── media/               # (chưa có)
    ├── cart/                # không export
    ├── inventory/           # export InventoryService
    ├── checkout/            # phần đặt đơn COD của ordering; không export
    ├── ordering/            # (chưa có) phần còn lại của ordering
    ├── payment/             # export PaymentService; chưa có route HTTP
    ├── fulfillment/         # (chưa có)
    ├── notification/        # (chưa có)
    ├── returns-refunds/     # (chưa có)
    └── administration/      # (chưa có) settings/ compliance/ reporting/
```

Chi tiết bên dưới mô tả cấu trúc các module đang triển khai và cần được giữ ổn định; chúng cũng là mẫu cho feature tương ứng trong cây mục tiêu.

Trong một module, giữ các thư mục theo **thực thể**; bên trong mỗi thực thể, file được nhóm theo **vai trò**. Chỉ tạo thư mục vai trò có file thực tế. Với audience, `admin/` và `storefront/` là nhánh thư mục chính; tiền tố `admin-` trong tên file được giữ làm tín hiệu bổ trợ để tìm file và bảo toàn tên class/`operationId`:

```text
modules/catalog/                           # đã chuyển sang kiến trúc chung (task 43, 44)
├── catalog.module.ts                      # gốc composition cho product, product-option và pricing; export CatalogService
├── application/catalog.service.ts         # CatalogService (công khai) + ports/; domain/ và infrastructure/ của nó
├── product/
│   ├── domain/                            # model, const enum, bộ lọc tìm kiếm
│   ├── application/                       # ProductService, AdminProduct*Service + ports/
│   ├── infrastructure/                    # adapter Prisma, product-search.query.ts, testing/
│   ├── presentation/                      # DTO + mapper dùng chung hai bề mặt
│   ├── admin/{controllers,dto}/
│   └── storefront/{controllers,dto}/
├── category/                              # tách Core/Admin/Storefront Nest module
│   ├── category.module.ts  category-core.module.ts
│   ├── domain/{models,tree,localization,image,errors}/
│   ├── application/                       # service + ports/ (abstract class)
│   ├── infrastructure/                    # adapter Prisma, translation client, testing/
│   ├── admin/{controllers,dto,mappers}/  admin-category.module.ts
│   └── storefront/{controllers,dto,mappers}/  storefront-category.module.ts
├── product-option/
│   ├── domain/  application/  infrastructure/  presentation/
│   ├── admin/{controllers,dto}/
│   └── storefront/controllers/
└── pricing/
    ├── domain/  application/  infrastructure/   # PricingService công khai trong catalog
    └── admin/{controllers,dto}/

modules/auth/             # tách từ identity (ADR 0023), tên thư mục theo ADR 0024
├── auth.module.ts
├── api/{controllers,decorators,dto,guards}/   # route /auth/* dùng chung cho hai bề mặt
├── services/{contracts,login,signup,password,email-link}/
├── models/
├── data/{prisma,google}/
└── utils/                # *.util.ts của module (ADR 0029)

modules/user-profile/     # tách từ identity (ADR 0023)
├── user-profile.module.ts
├── domain/  application/  infrastructure/
├── storefront/{controllers,dto}/
└── admin/{controllers,dto,mappers}/

modules/voucher/          # đã chuyển đổi (task 42)
├── voucher.module.ts
├── domain/
├── application/          # + ports/
├── infrastructure/
└── admin/                # controllers/ + dto/
```

Trong module có API cho cả Storefront và Admin CMS, nhóm controller và DTO theo `storefront/` hoặc `admin/`; service/mapper riêng cho một phía cũng theo nhóm tương ứng. Controller, DTO và thành phần HTTP dùng chung cho hai bề mặt nằm trong `presentation/` (tên mới `api/`, ví dụ `/auth/*`, ADR 0023); domain thuần nằm trong `domain/`. Chỉ tạo nhóm thực sự có file, không để thư mục rỗng. Swagger dùng tag riêng có tiền tố `Storefront —` hoặc `Admin CMS —`. Test `*.spec.ts` đặt cạnh file được test trong nhóm tương ứng.

Mọi module tuân thủ [module-architecture-conventions.md](../conventions/module-architecture-conventions.md) (bộ khung `domain/`, `application/`, `infrastructure/`, `presentation/`, `admin/`, `storefront/`); `category/` là ví dụ cấu trúc đầy đủ và được `CatalogModule` import qua `CategoryModule`. Các port outbound thuộc Application, adapter công nghệ thuộc Infrastructure. Tách file theo trách nhiệm, giới hạn dòng theo [module-architecture-conventions.md §8](../conventions/module-architecture-conventions.md#8-giới-hạn-kích-thước-file). Mỗi PR đổi cấu trúc phải cập nhật cây ở §4 trong cùng PR.

## 5. Code còn khác mục tiêu (phần dùng chung)

- Chưa có `worker`, outbox, queue và Redis; rate limit chạy trong bộ nhớ process ([03-api.md §1](./03-api.md#1-request-pipeline)).
- Log chưa che PII và chưa ghi IP dạng HMAC tập trung; các cơ chế bảo mật khác còn thiếu: [05-auth-security.md §9](./05-auth-security.md#9-code-còn-khác-mục-tiêu).
- Kho ảnh là Cloudinary, chưa phải kho chuẩn S3 ([06-integrations.md](./06-integrations.md)).
- Schema: [11-database.md §7](./11-database.md#7-schema-hiện-tại-khác-mục-tiêu). Module: mục "hiện trạng" trong từng `modules/<module>.md`, ví dụ [modules/auth.md §10](./modules/auth.md#10-hiện-trạng-triển-khai-as-built).
