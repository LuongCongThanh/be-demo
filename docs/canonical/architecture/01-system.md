# 01. Hệ thống và ranh giới module

> Trạng thái: **Nháp** cho tổng quan (§1–5); **Đã chốt cho MVP** cho ranh giới module (§6–10), theo [quy ước](../../README.md#trạng-thái-tài-liệu). Phạm vi sản phẩm theo [01-vision-scope.md](../business/01-vision-scope.md).

## 1. Bối cảnh

Backend cho một cửa hàng thời trang bán lẻ trong nước: một người bán, chỉ VND, nội dung tiếng Việt, giao diện vi/en (`01-vision-scope` §5). Hai kênh dùng chung một backend:

- **Storefront** — Người mua duyệt sản phẩm; Khách hàng đăng nhập mua hàng và xem đơn của mình.
- **Back-office** — Staff và Admin xử lý đơn, tồn kho, sản phẩm, voucher, cấu hình.

Quy mô MVP giả định 500–5.000 đơn/ngày ([NFR](08-operations.md#14-quy-mô)).

## 2. Stack

| Thành phần    | Lựa chọn                       | Vai trò                                                                |
| ------------- | ------------------------------ | ---------------------------------------------------------------------- |
| Ứng dụng      | NestJS (TypeScript)            | API và worker, cùng một codebase                                       |
| Database      | PostgreSQL + Prisma            | Nguồn dữ liệu chính, mọi trạng thái thương mại                         |
| Cache / queue | Redis + BullMQ                 | Rate limit, cache, hàng đợi job; **không** là nguồn dữ liệu (ADR 0008) |
| Lưu file      | Object storage (S3-compatible) | Ảnh Sản phẩm theo màu (BR-CAT-05)                                      |
| Thanh toán    | VNPay, MoMo, COD               | ADR 0004                                                               |
| Vận chuyển    | GHN                            | Phí ship, Vận đơn, trạng thái giao                                     |
| Email         | Nhà cung cấp email giao dịch   | Thông báo đơn (BR-NTF-*)                                               |

## 3. Phong cách kiến trúc

**Modular monolith**: một deployable, chia module theo nghiệp vụ ([§6](#6-danh-sách-module-mục-tiêu)), ranh giới rõ để có thể tách service sau nếu có bằng chứng cần. Cùng một image chạy ở hai vai trò:

- **API** — nhiều replica stateless sau load balancer.
- **Worker** — xử lý outbox, BullMQ, job định kỳ ([04-data-flows.md](04-data-flows.md)).

## 4. Sơ đồ hệ thống

```mermaid
flowchart LR
    SF["Storefront web<br/>(Người mua, Khách hàng đăng nhập để mua)"]
    BO["Back-office web<br/>(Staff, Admin)"]
    LB["Load balancer / TLS"]
    API["NestJS API<br/>(nhiều replica)"]
    W["NestJS Worker"]
    DB[("PostgreSQL")]
    R[("Redis")]
    S3["Object storage"]
    VNP["VNPay"]
    MOMO["MoMo"]
    GHN["GHN"]
    MAIL["Email provider"]

    SF --> LB
    BO --> LB
    LB --> API
    API --> DB
    API <--> R
    API --> S3
    W --> DB
    W <--> R
    API -->|tạo link thanh toán| VNP
    API -->|tạo link thanh toán| MOMO
    VNP -->|IPN| LB
    MOMO -->|IPN| LB
    API -->|tính phí ship| GHN
    W -->|tạo Vận đơn, đối soát| GHN
    GHN -->|webhook trạng thái| LB
    W -->|đối soát thanh toán| VNP
    W -->|đối soát thanh toán| MOMO
    W --> MAIL
```

Chi tiết từng tích hợp: [04-data-flows.md](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài).

## 5. Nguyên tắc kiến trúc

1. **PostgreSQL là nguồn sự thật.** Mọi thay đổi trạng thái đơn, tồn kho, thanh toán nằm trong transaction PostgreSQL; Redis mất không làm mất dữ liệu thương mại (ADR 0008).
2. **Không tin client.** Giá, tổng tiền, Voucher tính lại ở backend (BR-ORD-07, ADR 0013); trạng thái thanh toán chỉ từ IPN/Đối soát (BR-PAY-02).
3. **Side effect qua outbox.** Email, Vận đơn, thông báo được ghi outbox cùng transaction, worker xử lý at-least-once và idempotent (ADR 0003, ADR 0007).
4. **Idempotent ở mọi ranh giới.** Checkout, tạo thanh toán, IPN, webhook GHN, yêu cầu Hoàn tiền ([03-api.md](03-api.md) §6, BR-PAY-03, BR-REF-06).
5. **State machine tường minh.** Mọi chuyển trạng thái Đơn không có trong bảng T1–T14 bị từ chối ([05-order-lifecycle.md](../business/05-order-lifecycle.md) §3).
6. **Bản chụp bất biến.** Đơn lưu bản chụp giá, địa chỉ, phần Voucher (ADR 0012).
7. **Ghi audit back-office.** Mọi thao tác ghi của Staff/Admin có ai, khi nào, trước/sau (`02-actors-permissions` §4).
8. **Tối giản trước, tối ưu khi đo được.** Cache, search engine, tách service chỉ thêm khi có số liệu ([08-operations.md](08-operations.md)).

> Phần §6–10 **Đã chốt cho MVP**. §9 là nơi duy nhất ghi cây `src/`, gồm nhánh đang có và nhánh chưa có; không tạo thư mục placeholder. Quy ước đặt tên và cấu trúc file: [conventions](../conventions/).

## 6. Danh sách module mục tiêu

Module phẳng, mỗi module một seam nghiệp vụ, tên theo [GLOSSARY](../../../GLOSSARY.md). Nhóm **Catalog / Operations / Administration** chỉ là nhóm logic (tên nhóm trong `Permission` enum, tag Swagger, menu CMS), không phải thư mục.

Danh sách dưới đây mô tả module nghiệp vụ của kiến trúc mục tiêu. Hiện source đã triển khai `auth`, `user-profile`, `catalog` (gồm `category`, `product`, `product-option`, `size-chart`, `fabric`, `style-option`, `pricing`), `voucher`, `cart`, `inventory`, `checkout` (phần đặt đơn COD của `ordering`) và `payment` (chưa có route HTTP); các module còn lại là định hướng, chưa phải thư mục cần tạo (§9).

| Nhóm           | Module            | Trách nhiệm                                                                                                                                                          | Nghiệp vụ                                                                                                                             |
| -------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Administration | `auth`            | Xác thực và phân quyền cho cả storefront lẫn back-office (một bộ `/auth/*`): đăng ký, đăng nhập, Google, Phiên đăng nhập, token email, đổi mật khẩu; Vai trò, Quyền  | E5, US-1001, ADR 0005, ADR 0023 — [modules/auth.md](modules/auth.md)                                                                  |
| Administration | `user-profile`    | Thông tin cá nhân của Tài khoản: Hồ sơ (`/me`), sổ địa chỉ, Admin quản lý Quản lý shop, Quản lý shop/Admin xem và khoá Khách hàng                                    | E5, US-1001, US-1301, ADR 0023 — [modules/user-profile.md](modules/user-profile.md)                                                   |
| Catalog        | `catalog`         | Danh mục nhiều cấp, Sản phẩm, Biến thể size×màu, Size, Màu, ảnh theo màu, Vải, Kiểu ve, Kiểu cổ, tìm kiếm/lọc, Giá khuyến mãi (`pricing/`)                           | BR-CAT-_, BR-PRC-_, E1, E8, ADR 0001 — [modules/catalog.md](modules/catalog.md), [modules/pricing.md](modules/pricing.md)             |
| Catalog        | `voucher`         | Voucher, điều kiện áp dụng, Lượt dùng Voucher                                                                                                                        | BR-VCH-*, E9 — [modules/pricing.md](modules/pricing.md)                                                                               |
| Catalog        | `media`           | Upload/xoá ảnh qua `infrastructure/storage`                                                                                                                          | BR-CAT-05                                                                                                                             |
| Operations     | `cart`            | Giỏ hàng server-side của Khách hàng đã đăng nhập                                                                                                                     | BR-CRT-01, BR-CRT-04–06, E2, ADR 0009, ADR 0027 — [modules/cart.md](modules/cart.md)                                                  |
| Operations     | `inventory`       | Tồn kho theo Biến thể × Kho, Giữ hàng, Hàng chờ xuất, nhập/điều chỉnh, Kiểm kê, sổ biến động                                                                         | BR-INV-*, E7, ADR 0003, ADR 0010 — [modules/inventory.md](modules/inventory.md)                                                       |
| Operations     | `ordering`        | Tính thử, checkout của Khách hàng, phân bổ Voucher vào dòng đơn, Đơn hàng, state machine, huỷ, Cờ cần xử lý                                                          | BR-ORD-*, E3, E4, E6, ADR 0012–0013, ADR 0027 — [modules/ordering.md](modules/ordering.md)                                            |
| Operations     | `payment`         | Thanh toán COD/online, IPN inbox, Đối soát; adapter VNPay/MoMo ở `modules/payment/data/gateways`; `checkout` điều phối                                               | BR-PAY-*, ADR 0004 — [modules/payments.md](modules/payments.md)                                                                       |
| Operations     | `fulfillment`     | Phí ship, Vận đơn GHN, webhook và đối soát trạng thái giao, ánh xạ địa chỉ                                                                                           | BR-SHP-*, US-1004 — [modules/fulfillment.md](modules/fulfillment.md)                                                                  |
| Operations     | `returns-refunds` | Đổi trả, Yêu cầu Hoàn tiền, ghi nhận Hoàn tiền thủ công                                                                                                              | BR-REF-_, BR-RET-_, ADR 0006 — [modules/refunds-returns.md](modules/refunds-returns.md)                                               |
| Operations     | `notification`    | Email giao dịch theo ngôn ngữ người nhận, EmailLog; consumer của outbox; transport ở `infrastructure/mail`                                                           | BR-NTF-* — [modules/notifications.md](modules/notifications.md)                                                                       |
| Administration | `administration`  | `settings/` cấu hình vận hành; `audit/` đọc audit log; `compliance/` đồng ý xử lý dữ liệu, yêu cầu xoá, lịch sử truy cập; `reporting/` doanh thu, bán chạy, xuất đơn | US-1002, US-1003, BR-REV-*, [06-compliance.md](../business/06-compliance.md) — [modules/administration.md](modules/administration.md) |

Hạ tầng dùng chung (không phải module nghiệp vụ): `config`, `common` (pagination, Swagger, utils, validation), `http` (filter, middleware của HTTP pipeline), `security` (authentication, authorization), và `infrastructure/` (database, audit, mail, observability, storage cùng các adapter kỹ thuật khác).

## 7. Quyền sở hữu dữ liệu

Chỉ module sở hữu được **ghi** vào bảng của nó; module khác gọi service public của module đó. Đọc chéo cho mục đích hiển thị được phép qua service, không truy vấn thẳng bảng của module khác. Bảng nào thuộc module nào: [11-database.md §1](11-database.md#1-tổng-quan) (nguồn duy nhất). Cách chia file Prisma theo [prisma-conventions.md §1](../conventions/prisma-conventions.md#1-vị-trí-file); file Prisma không quyết định quyền sở hữu.

Một use case cần ghi nhiều module (ví dụ checkout: `ordering` + `cart` + `inventory` + `voucher` + `payment`) chạy trong **một transaction** do module điều phối (`ordering`) mở bằng `TransactionRunner.run()`; module điều phối gọi service công khai của từng module khác, các adapter tự nhập vào giao dịch đang mở nên không có `tx` nào đi qua service hay Port, và không module nào ghi bảng của module khác ([module-architecture-conventions.md §6](../conventions/module-architecture-conventions.md#6-transaction), [04-data-flows.md](04-data-flows.md)).

## 8. Quy tắc phụ thuộc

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
    user-profile --> fulfillment
    administration --> ordering
```

- Phụ thuộc một chiều, không vòng. Khi module dưới cần báo ngược lên (ví dụ `fulfillment` báo đã giao), dùng **domain event** qua outbox — không import ngược ([04-data-flows.md](04-data-flows.md)). Thanh toán online không cần chiều ngược: `ordering` (module code `checkout`) nhận IPN và tự xác nhận qua `PaymentService` ([modules/payments.md](modules/payments.md) §1).
- `notification`, `administration` chỉ được gọi tới hoặc lắng nghe event; mặc định không module nghiệp vụ nào phụ thuộc vào chúng để hoàn thành transaction. Ngoại lệ có giới hạn: đọc/ghi Bằng chứng đồng ý của `compliance` qua Port trong transaction đăng ký/kích hoạt (103), Google (98) và thay đổi lựa chọn marketing trong tài khoản (112), theo [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md). Không ghi consent mới ở checkout (ADR 0027). Adapter thuộc compliance và được ghép tại composition root, không import ngược Nest module hoặc mở chiều gọi sang erasure/settings/reporting.
- `inventory` không gọi module nghiệp vụ nào nhưng cần đọc Biến thể của `catalog` và tên người thao tác của `user-profile` cho danh sách Tồn kho và sổ biến động: nó khai Port `VariantDirectory`, `ActorDirectory` trong `services/contracts/`, ghép tại composition root `src/composition/inventory-directories.module.ts` bằng `CatalogService` và `UserProfileService` ([ADR 0035](../adr/0035-inventory-reads-catalog-and-profile-through-ports.md)). Chiều `catalog → inventory` giữ nguyên, không có vòng import.
- `checkout` đọc Cấu hình vận hành (phí ship dự phòng, ngưỡng miễn phí ship, hạn mức COD) của `administration` qua Port `CheckoutSettings` trong `services/contracts/`, ghép tại composition root `src/composition/checkout-settings.module.ts` bằng `AdministrationService` ([ADR 0036](../adr/0036-checkout-reads-settings-through-port.md)). `checkout` không import `administration`; đây là ngoại lệ thứ hai cho quy tắc `administration` ở trên, chỉ đọc, đọc mỗi lần Tính thử.
- `returns-refunds` khoá và đọc đơn của `checkout` qua Port `OrderDirectory` trong `services/contracts/`, ghép tại composition root `src/composition/order-directory.module.ts` bằng `CheckoutService` (cùng mẫu ADR 0035). Ở code chiều import là `checkout → returns-refunds`: job Hoàn tất (T13) hỏi `ReturnsRefundsService.hasOpen` trong worker. `CheckoutOrdersModule` nhẹ, nên worker không nạp cả `CheckoutModule`.
- **Cửa ngõ module là `exports` trong `<module>.module.ts`.** Mỗi module export đúng một service public (`InventoryService`, `VoucherService`, `PaymentService`, `FulfillmentService`, `OrderingService`, `CatalogService`, `AuthService`, `UserProfileService`; `AuthModule` export thêm `PassportModule` cho guard JWT). Service ruột không export. Module khác `imports: [XModule]` và inject service đó, không import file ruột theo đường dẫn. `CategoryModule` là feature module nội bộ của Catalog: `CatalogModule` import module này để sở hữu Category endpoints và composition, không export provider nghiệp vụ ra ngoài Catalog. Category dùng `CategoryCoreModule` cho persistence/Port binding và `AdminCategoryModule` / `StorefrontCategoryModule` cho controllers/providers; chỉ surface mới import Core trực tiếp. Không có file facade riêng.
- Mọi truy cập DB đi qua Persistence Port (`abstract class` làm token); I/O ngoài DB dùng port dùng chung (`src/infrastructure/**/*.port.ts`) hoặc port riêng của module. Thư viện thuần không I/O không cần port. Xem [module-architecture-conventions.md §4](../conventions/module-architecture-conventions.md#4-port-và-di).
- `common/` là tầng dùng chung ít phụ thuộc: không import `http/`, `security/`, `infrastructure/` hoặc `modules/`. `http/` và `security/` được phép dùng `common/` và adapter cần thiết từ `infrastructure/`, nhưng không import `modules/`. `infrastructure/` có thể dùng thành phần dùng chung từ `common/`, không import `modules/`. Hợp đồng `Permission` và `JwtPayload` dùng chung giữa authentication/authorization nằm ở `security/contracts/` để tránh phụ thuộc vòng giữa hai nhánh. `RequestContext` và `AppLogger` thuộc `infrastructure/observability/logging/`; middleware HTTP dùng `RequestContext` nhưng không sở hữu nó.
- `bootstrap/` chỉ lắp ráp cấu hình ứng dụng (ValidationPipe, versioning, Swagger); không đưa implementation HTTP/security vào `bootstrap/`.
- Mọi module (kể cả các feature Catalog) theo một flow: Controller → Application → Port ← Infrastructure Adapter, wiring DI tại file module ([ADR 0015](../adr/0015-one-layered-architecture-for-every-module.md), [module-architecture-conventions.md](../conventions/module-architecture-conventions.md)).

### 8.1. Composition root và Nest feature modules

`CatalogModule` vẫn là composition root bên ngoài cho Catalog và import `CategoryModule` (module duy nhất tách Core/Admin/Storefront Nest module); `AuthModule` và `UserProfileModule` mỗi module một file module; `VoucherModule` tiếp tục là module độc lập. Không tạo `product.module.ts` hoặc Nest feature module con khác chỉ để mỗi folder có một module file.

Chỉ xem xét tách Nest feature module khi có nhu cầu độc lập thực tế về ownership, lifecycle, kiểm thử hoặc export service. Trước khi tách, lập dependency graph giữa các feature, giữ hướng phụ thuộc một chiều, tránh vòng import và chỉ export API mà feature khác cần. Không dùng số file hay số dòng làm ngưỡng tự động.

## 9. Cấu trúc thư mục

Đây là nơi duy nhất mô tả cây `src/` của repo này. Cây dưới gồm cả source đang có và các nhánh dự kiến; nhánh ghi **(chưa có)** chỉ là định hướng, **không tạo trước thư mục hoặc module rỗng**. Chỉ thêm nhánh khi bắt đầu có implementation thực tế. Quy tắc đặt tên, thư mục con, barrel file và alias: [coding-style-conventions.md](../conventions/coding-style-conventions.md). Tên thư mục lớp trong module theo [ADR 0024](../adr/0024-plain-names-for-module-layer-folders.md): mọi module dùng `api/`, `services/`, `services/contracts/`, `models/`, `data/` ([module-architecture-conventions.md §2](../conventions/module-architecture-conventions.md#2-bộ-khung-thư-mục)).

```text
src/
├── main.ts
├── worker.ts                # tiến trình worker: outbox dispatcher + consumer BullMQ (Ticket 125)
├── sync-ghn-wards.ts        # lệnh chạy một lần: đồng bộ ánh xạ phường/xã sang GHN (Ticket 129)
├── app.module.ts
├── worker.module.ts         # gốc của worker, không HTTP
├── bootstrap/               # configure-app.ts, openapi.ts
├── config/                  # env.validation.ts
├── common/                  # errors/ pagination/ swagger/ utils/ validation/
├── http/                    # filters/ middleware/ cho HTTP pipeline
├── security/                # contracts/ authentication/ authorization/ dùng toàn app
├── generated/               # generated Prisma Client; ignored by Git
├── infrastructure/
│   ├── database/            # prisma.module, prisma.service, prisma-error.util, TransactionRunner
│   ├── audit/               # ghi audit log trong transaction nghiệp vụ
│   ├── data-access-log/     # ghi lịch sử truy cập dữ liệu cá nhân (CMP-07), HMAC SĐT
│   ├── idempotency/
│   ├── mail/                # transport SMTP thuần
│   ├── observability/       # health/ metrics/ logging/
│   ├── storage/             # cloudinary.client
│   ├── shipping/            # (chưa có) GHN adapters
│   ├── outbox/              # port Outbox (ghi trong giao dịch), dispatcher, processor, consumer, dọn dòng cũ
│   └── queue/               # port JobQueue + adapter BullMQ (REDIS_URL)
└── modules/
    ├── auth/                # export AuthService, PassportModule
    ├── user-profile/        # export UserProfileService (chỉ composition root dùng, ADR 0035)
    ├── catalog/             # product/ category/ product-option/ size-chart/ fabric/ style-option/ pricing/; export CatalogService
    ├── voucher/             # export VoucherService
    ├── media/               # (chưa có)
    ├── cart/                # export CartService (checkout bỏ dòng đã đặt khỏi giỏ)
    ├── inventory/           # export InventoryService
    ├── checkout/            # phần đặt đơn COD của ordering; CheckoutOrdersModule export CheckoutService (chỉ đọc đơn)
    ├── ordering/            # (chưa có) phần còn lại của ordering
    ├── payment/             # export PaymentService; chưa có route HTTP
    ├── fulfillment/         # danh mục tỉnh/thành, phường/xã, ánh xạ sang GHN, Vận đơn và sự kiện GHN; export FulfillmentService
    ├── notification/        # (chưa có)
    ├── returns-refunds/     # Đổi trả, Hoàn tiền thủ công; export ReturnsRefundsService
    └── administration/      # settings/ audit/ compliance/; export AdministrationService (chỉ composition root dùng); reporting/ chưa có
```

Chi tiết bên dưới mô tả cấu trúc các module đang triển khai và cần được giữ ổn định; chúng cũng là mẫu cho feature tương ứng trong cây mục tiêu.

Trong một module, giữ các thư mục theo **thực thể**; bên trong mỗi thực thể, file được nhóm theo **vai trò**. Chỉ tạo thư mục vai trò có file thực tế. Với audience, `admin/` và `storefront/` là nhánh thư mục chính; tiền tố `admin-` trong tên file được giữ làm tín hiệu bổ trợ để tìm file và bảo toàn tên class/`operationId`:

```text
modules/catalog/                           # đã chuyển sang kiến trúc chung (task 43, 44)
├── catalog.module.ts                      # gốc composition cho product, product-option, size-chart, fabric, style-option và pricing; export CatalogService
├── services/catalog.service.ts            # CatalogService (công khai) + contracts/; models/ và data/ của nó
├── product/
│   ├── models/                            # model, const enum, bộ lọc tìm kiếm
│   ├── services/                          # ProductService, AdminProduct*Service + contracts/
│   ├── data/                              # adapter Prisma, product-search.query.ts
│   ├── api/{dto,mappers}/                 # DTO + mapper dùng chung hai bề mặt
│   ├── admin/{controllers,dto}/
│   ├── storefront/{controllers,dto}/
│   └── testing/
├── category/                              # tách Core/Admin/Storefront Nest module
│   ├── category.module.ts  category-core.module.ts
│   ├── models/{image,tree}/
│   ├── services/                          # service + contracts/ (abstract class)
│   ├── data/{prisma,translation}/
│   ├── admin/{controllers,dto,mappers}/  admin-category.module.ts
│   ├── storefront/{controllers,dto,mappers}/  storefront-category.module.ts
│   └── testing/
├── product-option/
│   ├── models/  services/  data/  api/dto/
│   ├── admin/{controllers,decorators,dto}/
│   └── storefront/controllers/
├── size-chart/                            # Bảng số đo (BR-CAT-23)
│   ├── models/  services/  data/  api/dto/
│   ├── admin/{controllers,dto}/
│   └── storefront/controllers/
├── fabric/                                # Vải (BR-CAT-24)
│   ├── models/  services/  data/  api/{dto,mappers}/
│   ├── admin/{controllers,dto}/
│   └── storefront/{controllers,dto}/
├── style-option/                          # Kiểu ve, Kiểu cổ (BR-CAT-25.3)
│   ├── models/  services/  data/  api/{dto,mappers}/
│   └── admin/{controllers,dto}/
└── pricing/
    ├── models/  services/  data/          # PricingService công khai trong catalog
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
├── api/{controllers,dto}/   # /me dùng chung hai bề mặt
├── models/  services/  data/
├── storefront/{controllers,dto,mappers}/
├── admin/{controllers,dto,mappers}/
└── testing/

modules/payment/
├── payment.module.ts
├── models/  services/    # + contracts/
└── data/{prisma,gateways/{momo,vnpay}}/

modules/voucher/          # đã chuyển đổi (task 42)
├── voucher.module.ts
├── models/
├── services/             # + contracts/
├── data/
└── admin/                # controllers/ + dto/
```

Trong module có API cho cả Storefront và Admin CMS, nhóm controller và DTO theo `storefront/` hoặc `admin/`; service/mapper riêng cho một phía cũng theo nhóm tương ứng. Controller, DTO và thành phần HTTP dùng chung cho hai bề mặt nằm trong `api/` (ví dụ `/auth/*`, ADR 0023); domain thuần nằm trong `models/`. Chỉ tạo nhóm thực sự có file, không để thư mục rỗng. Swagger dùng tag riêng có tiền tố `Storefront —` hoặc `Admin CMS —`. Test `*.spec.ts` đặt cạnh file được test trong nhóm tương ứng.

Mọi module tuân thủ [module-architecture-conventions.md](../conventions/module-architecture-conventions.md) (bộ khung `models/`, `services/`, `data/`, `api/`, `admin/`, `storefront/`); `category/` là ví dụ cấu trúc đầy đủ và được `CatalogModule` import qua `CategoryModule`. Các port outbound nằm ở `services/contracts/`, adapter công nghệ ở `data/`. Tách file theo trách nhiệm, giới hạn dòng theo [module-architecture-conventions.md §8](../conventions/module-architecture-conventions.md#8-giới-hạn-kích-thước-file). Mỗi PR đổi cấu trúc phải cập nhật cây ở §9 trong cùng PR.

## 10. Code còn khác mục tiêu (phần dùng chung)

- Outbox, queue và tiến trình worker đã có (Ticket 125) ; producer và consumer nghiệp vụ đầu tiên là bàn giao tạo Vận đơn GHN (Ticket 32), chạy trong worker qua `CheckoutWorkerModule`. Email (Ticket 35) và thanh toán online (Ticket 29) chưa có. Redis dùng cho rate limit ([03-api.md §1](03-api.md#1-request-pipeline), Ticket 107) và hàng đợi BullMQ của worker.
- Log chưa che PII và chưa ghi IP dạng HMAC tập trung; các cơ chế bảo mật khác còn thiếu: [05-auth-security.md §9](05-auth-security.md#9-code-còn-khác-mục-tiêu).
- Kho ảnh là Cloudinary, chưa phải kho chuẩn S3 ([catalog §12](modules/catalog.md#12-object-storage-cho-ảnh-sản-phẩm)).
- Schema: [11-database.md §7](11-database.md#7-schema-hiện-tại-khác-mục-tiêu). Module: mục "hiện trạng" trong từng `modules/<module>.md`, ví dụ [modules/auth.md §10](modules/auth.md#10-hiện-trạng-triển-khai-as-built).
