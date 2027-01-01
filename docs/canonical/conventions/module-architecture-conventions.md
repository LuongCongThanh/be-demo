# Convention: kiến trúc module (mọi module trong `src/modules`)

> 📖 Xem [README.md](README.md) để biết vị trí file này trong bộ convention. Quyết định gốc: [ADR 0015](../adr/0015-one-layered-architecture-for-every-module.md). Lý do và các phương án đã loại: mục "Các phương án đã cân nhắc" của ADR 0015 (khảo sát gốc của Initiative `src-wide-architecture-standard` đã xoá khỏi cây, tra qua [chỉ mục archive](../../supporting/archive/README.md)). Bản rút gọn cho agent: [`.claude/rules/module-architecture.md`](../../../.claude/rules/module-architecture.md).

Đây là **nguồn chuẩn duy nhất** cho phân tầng, vị trí file, Port/adapter, DI, lỗi, transaction và ranh giới module. Mọi module trong `src/modules` dùng **một** kiến trúc Hexagonal, không có ngoại lệ cho module nhỏ. Tiêu chí chất lượng code nằm ở [code-quality-conventions.md](code-quality-conventions.md); đặt tên file và import alias ở [coding-style-conventions.md](coding-style-conventions.md).

**Phạm vi áp dụng.** Quy tắc áp dụng cho mọi module và feature trong `src/modules`, không có ngoại lệ.

**Thành phần dùng chung.** Bộ lỗi `src/common/errors/`, `TransactionRunner` (`src/infrastructure/database/transaction-runner.port.ts`) cùng `nestjs-cls`, và các port dùng chung (Idempotency, Mail, Storage, Audit) có sẵn trong repo ([nền móng dùng chung](../../supporting/plan/tasks/done/39-shared-architecture-foundations.md)). Bộ sinh luật lint ([bộ sinh luật lint](../../supporting/plan/tasks/done/40-lint-boundary-generator.md)) chặn cả bảy luật trên mọi thư mục dưới `src/modules/`, nên module mới được bảo vệ ngay từ commit đầu tiên.

## 1. Nguyên tắc

1. `models/` thuần; service ở `services/` gọi Port; mọi truy cập DB đi qua Persistence Port, adapter Prisma ở `data/`; wiring DI ở file module.
2. Cấu trúc phải dễ tìm: mỗi thành phần chỉ có một chỗ để đặt. Chỉ tạo thư mục khi có file thật, không tạo thư mục rỗng để dự phòng.
3. Không tạo abstraction (Port, mapper, service) cho logic thuần không có outbound I/O. Cái giá chấp nhận được của một bố cục duy nhất là module CRUD nhỏ có nhiều file hơn.
4. Khi refactor cấu trúc, giữ nguyên hành vi (Swagger diff rỗng).

## 2. Bộ khung thư mục

Bảng dưới là quy tắc đặt file, không phải cây của một module cụ thể. Tên thư mục theo [ADR 0024](../adr/0024-plain-names-for-module-layer-folders.md); mọi module đã dùng tên này ([Ticket 119](../../supporting/plan/tasks/done/119-migrate-all-modules-to-plain-layout.md)). Ví dụ thật: [`src/modules/auth/`](../../../src/modules/auth/), [`src/modules/catalog/category/`](../../../src/modules/catalog/category/); cây as-built của toàn `src` ở [01-system.md §9](../architecture/01-system.md#9-cấu-trúc-thư-mục) và `../architecture/modules/*.md`.

| Thư mục / file        | Vai trò                                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models/`             | Domain Model (`type`/`interface` thuần), luật nghiệp vụ thuần, hằng số, enum, lỗi nghiệp vụ của module                                                                                               |
| `services/`           | Service/use case, Application Result, class công khai `<module>.service.ts`. Không lặp `services/` trong thư mục bề mặt                                                                              |
| `services/contracts/` | Port mà `services/` cần: Persistence Port và port I/O riêng của module                                                                                                                               |
| `data/`               | Adapter Prisma (`prisma-<name>.repository.ts`), client bên ngoài, storage; Persistence Record và mapping Prisma → Domain Model                                                                       |
| `api/`                | Thành phần HTTP dùng cho cả hai bề mặt: strategy, interceptor, guard, DTO có ý nghĩa giống hệt ở hai bên, và `controllers/` + `dto/` của route dùng chung cho hai bề mặt (ví dụ `/auth/*`, ADR 0023) |
| `admin/`              | Bề mặt **Back-office** (không phải Vai trò Admin): chỉ `controllers/`, `dto/`, `mappers/`, `decorators/` và guard riêng của bề mặt                                                                   |
| `storefront/`         | Bề mặt **Storefront**: cùng cấu trúc với `admin/`                                                                                                                                                    |
| `utils/`              | Mọi `*.util.ts` của module ([ADR 0029](../adr/0029-module-helper-files-grouped-by-kind.md))                                                                                                          |
| `testing/`            | Fake và provider dùng chung cho test của module (với `catalog`: của feature). Không chứa logic production                                                                                            |
| `<module>.module.ts`  | Composition root: provider, controller, binding Port → adapter. Không chứa logic                                                                                                                     |

Quy ước thêm:

- Giữ thư mục bề mặt kể cả khi module chỉ có một bề mặt. `admin/` và tiền tố `admin-` nghĩa là bề mặt Back-office; Vai trò Admin do Quyền quyết định, không do thư mục.
- Module nhiều feature (`catalog`) lặp cùng bộ khung trong mỗi feature (`catalog/product/`, `catalog/category/`...).
- Tách Core/Admin/Storefront Nest module là quy tắc **có điều kiện**: chỉ khi module có cả hai bề mặt và mỗi bên có provider riêng đáng kể (hiện chỉ Category). Việc tách chỉ thêm file `*.module.ts`, không đổi bố cục thư mục. Mọi module khác dùng một file `*.module.ts`.
- `*.spec.ts` đặt cạnh file được test. Spec của service chạy service cùng adapter thật trên Prisma client giả đặt trong `services/` với đuôi `.spec.ts`; spec của adapter ở lại `data/`. Không spec nào chuyển vào `test/`: `npm test` chạy mọi `*.spec.ts` ngoài `scripts/` mà không có DB, còn test cần DB thật là `*.e2e-spec.ts` trong `test/` ([testing/strategy.md](../testing/strategy.md)).
- Không dùng `index.ts` (barrel); import bằng alias `#src/*` (xem coding-style §3, §4).

### 2.1. Luật để phẳng hay chia nhóm

- `services/` để phẳng khi có từ 8 service trở xuống; nhiều hơn thì gom theo nhóm việc `services/<nhóm>/` (ví dụ `auth/services/login/`). File dùng cho nhiều nhóm, `<module>.service.ts` và `contracts/` nằm ở gốc `services/`.
- `data/` để phẳng khi module chỉ dùng Prisma; từ hai công nghệ trở lên thì chia `data/<công nghệ>/` (ví dụ `auth/data/{prisma,google}/`, `payment/data/{prisma,gateways}/`).
- `models/` không lồng `models/models/`; chỉ tạo thư mục con khi một chủ đề có từ 2 file trở lên (ví dụ `catalog/category/models/{image,tree}/`).
- File phụ trợ gom theo loại ([ADR 0029](../adr/0029-module-helper-files-grouped-by-kind.md)): mọi `*.util.ts` vào một `utils/` ở gốc module; `*.decorator.ts`, `*.mapper.ts` vào `decorators/`, `mappers/` trong lớp dùng chúng (ví dụ `auth/api/decorators/`, `cart/storefront/decorators/`). Tạo thư mục ngay từ file đầu tiên. `utils/` không import `api/`, `admin/`, `storefront/`, `data/` của chính module.
- Tên cũ trước ADR 0024 (`application/`, `domain/`, `infrastructure/`, `presentation/`) không được dùng dưới `src/modules/`: `npm run lint:boundaries:check` báo lỗi khi gặp.

Trước khi tạo file, trả lời lần lượt: file giải quyết trách nhiệm gì; thuộc tầng nào; được phép import gì; có đặt được vào file hiện có không; có cần abstraction mới không; có thật sự dùng chung không.

## 3. Trách nhiệm từng tầng

- **`models/`** không import NestJS, Prisma, HTTP, Storage hay client ngoài. Chỉ có kiểu, luật thuần và lỗi nghiệp vụ.
- **`services/`** điều phối use case bằng Domain và Port. Không import adapter, `PrismaService`, `#src/generated/**` hay `nestjs-cls`. Không import hay trả về DTO/Presentation mapper.
- **`data/`** (cùng `src/infrastructure/` dùng chung) là nơi **duy nhất** làm việc trực tiếp với Prisma Client, SDK, HTTP client. Mapping dữ liệu DB sang kiểu Application dùng thuộc adapter; chuyển lỗi kỹ thuật tại biên này.
- **`admin/`, `storefront/`, `api/`** là HTTP adapter: nhận request, validate DTO, gọi service, gọi mapper, trả response. Không chứa truy vấn DB, nghiệp vụ phức tạp, `PrismaService` hay quản lý transaction.

### Bốn dạng dữ liệu

Không dùng lẫn các dạng sau; chỉ tạo riêng từng kiểu khi chúng khác nhau về ý nghĩa hoặc cấu trúc.

| Dạng                   | Nơi đặt                                     | Mục đích                                                                                                          |
| ---------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Domain Model**       | `models/`                                   | `type`/`interface` thuần, chỉ gồm field use case dùng; không class có hành vi. Adapter chuyển từ kiểu Prisma sang |
| **Application Result** | `services/`                                 | Kiểu đầu ra của use case, caller cần gì có đó; không phải DTO, không chứa kiểu Prisma                             |
| **Persistence Record** | `data/` (chỉ ở đây)                         | Dữ liệu theo schema/Prisma. Không đi qua Port, Application Result hay DTO                                         |
| **DTO**                | `admin/dto/`, `storefront/dto/`, `api/dto/` | Hợp đồng ở biên API (validation, Swagger). Không dùng làm kiểu nội bộ                                             |

Luồng: Controller → service → Application Result → **controller gọi mapper** → Response DTO. Mapper thuần (không DI, không truy vấn, không nghiệp vụ); phép chuyển đổi đơn giản có thể viết thẳng ở controller. Application không gọi mapper.

## 4. Port và DI

- **Persistence Port:** mỗi module (mỗi feature với `catalog`) có **một** Persistence Port gom mọi đọc/ghi các bảng nó sở hữu; chỉ tách khi port phục vụ các nhóm use case không liên quan (Category giữ các port đã tách). Chỉ khai báo phương thức use case cần.
- **Kiểu qua Port:** Domain Model, Application-defined projection, kiểu nguyên thủy và kiểu trung lập (`Date`). Không Prisma Model/Client/Persistence Record. Port không có tham số `tx`.
- **Token DI:** `abstract class` làm cả kiểu lẫn token, bind trong file module. Không dùng `Symbol` + `interface` + `@Inject(TOKEN)`.

```ts
constructor(private readonly carts: CartRepository) {}
// cart.module.ts
{ provide: CartRepository, useExisting: PrismaCartRepository }
```

- **Port dùng chung:** Mail, Storage, AuditLog, Idempotency, Clock mỗi thứ có **một** port đặt cạnh code hạ tầng (`src/infrastructure/**/*.port.ts`, ví dụ `src/infrastructure/mail/mail.port.ts`); module không bọc lại. `IdempotencyStore.start` trả `boolean` (`false` = khoá đã tồn tại, không ném P2002). Prisma không có port dùng chung (chỉ adapter dùng).
- **Port riêng của module:** I/O chỉ một module dùng (Google `OAuth2Client` của identity, Translation của Category) có port trong `services/contracts/` của module đó. Đặt tên theo khả năng, không gắn tên nhà cung cấp.
- **Giờ hiện tại** ([ADR 0016](../adr/0016-clock-port-for-time-based-rules.md)): `services/` đọc qua `Clock` (`src/infrastructure/clock/clock.port.ts`, `ClockModule` global), `models/` nhận `now` làm tham số; unit test truyền `FakeClock`. Luật R18 của `npm run conventions:check` cấm `new Date()` và `Date.now()` trong `services/` và `models/` (trừ spec); `data/` và `src/infrastructure/` không bị quét.
- **Không port** cho thư viện thuần, deterministic, không I/O (`JwtService` ký token) và cho logic nội bộ không có outbound I/O.
- Binding Port → adapter nằm ở file module sở hữu Port; không bind cùng Port ở hai nơi. Với `useExisting`, adapter phải được đăng ký và export từ module được import.
- Thành phần dùng chung toàn `src` (xem [01-system.md §8](../architecture/01-system.md#8-quy-tắc-phụ-thuộc)): tiện ích thuần ở `common/`, hạ tầng ở `infrastructure/`, bảo mật ở `security/`. Ba thư mục này không import `modules/`.

## 5. Xử lý lỗi

- Bộ lỗi nghiệp vụ dùng chung ở `src/common/errors/`, cùng kế thừa một lớp gốc: `NotFoundError` (404), `ConflictError` (409), `InvalidInputError` (400), `UnprocessableError` (422), `UnauthenticatedError` (401), `ForbiddenError` (403), `UnavailableError` (503, dịch vụ ngoài như Cổng thanh toán không dùng được).
- `models/` và `services/` chỉ ném lỗi từ bộ này (hoặc lớp con, ví dụ `CategorySlugConflictError extends ConflictError`); **không** import HTTP exception của `@nestjs/common`.
- `AllExceptionsFilter` (`src/http/filters/all-exceptions.filter.ts`) đổi lỗi sang HTTP ở **một chỗ duy nhất**, giữ nguyên mã HTTP, `message` và shape `{ statusCode, message, requestId }`. Không viết filter/interceptor ánh xạ theo module.
- Filter vẫn đổi lỗi Prisma (`P2002`, `P2003`, `P2011`, `P2014`, `P2025`) làm lưới an toàn. Adapter chỉ tự bắt lỗi Prisma khi cần message nghiệp vụ cụ thể (ví dụ trùng slug) và đổi sang lỗi chung.
- Tầng HTTP (guard, strategy, controller trong `api/`, `admin/`, `storefront/`) vẫn được ném HTTP exception của NestJS.
- Response, log level và request-id: [error-logging-conventions.md](error-logging-conventions.md).

## 6. Transaction

Một cách duy nhất cho toàn app: "hộp giao dịch" dựa trên `AsyncLocalStorage`.

- Service mở giao dịch bằng `await this.transactionRunner.run(async () => { ... })` rồi gọi port/service công khai như bình thường. Adapter Prisma tự dùng client của giao dịch đang mở (nếu có), không thì dùng client thường.
- `TransactionRunner.run<T>(work: () => Promise<T>, opts?: { isolationLevel?: Prisma.TransactionIsolationLevel; timeout?: number; maxWait?: number }): Promise<T>`: service chọn mức cô lập khi mở giao dịch (mặc định `Read Committed`); adapter nhập vào giao dịch không tự đặt isolation. Nơi gọi `run` sở hữu việc retry khi gặp `P2034`. Chỉ giao dịch ngoài cùng áp dụng `opts`.
- `TransactionRunner` là `abstract class` ở `src/infrastructure/database/transaction-runner.port.ts` (port dùng chung, khớp mẫu `*.port.js` của luật lint 2), cài đặt bằng `TransactionHost` của `@nestjs-cls/transactional` (kèm `nestjs-cls` và adapter Prisma). **Chỉ** code trong `src/infrastructure/` được import thư viện. Đổi thư viện sau này chỉ sửa `src/infrastructure/`.
- **Không** truyền `tx` qua port; **không** dùng `@Transactional()` trong service (gắn `services/` vào thư viện).
- Giao dịch lồng nhau nhập vào giao dịch ngoài (propagation Required): một service công khai dùng được cả khi gọi riêng lẫn bên trong giao dịch của checkout. Không dùng `Nested`/`RequiresNew` khi chưa có quyết định riêng.
- **Không gọi ra ngoài trong `run()`:** không gửi mail, upload, gọi Google/provider. Làm sau khi giao dịch xong hoặc qua outbox ([ADR 0003](../adr/0003-inventory-reservations-and-transactional-outbox.md)). Giữ giao dịch ngắn (Prisma hủy sau 5 s mặc định).
- **Transaction xuyên module** chạy qua service công khai của từng module; không module nào ghi bảng của module khác.
- **Khoá dòng** (`SELECT ... FOR UPDATE`) nằm ở adapter của module chủ bảng; caller yêu cầu bằng `{ lockForUpdate: true }`. Thứ tự khoá và quy tắc từng luồng: [04-data-flows.md](../architecture/04-data-flows.md). Cú pháp Prisma: [prisma-conventions.md §4](prisma-conventions.md#4-prisma-client-trong-nestjs).

## 7. Ranh giới module và feature

- Chỉ module chủ sở hữu ghi/đọc bảng của nó (ma trận ở [01-system.md §7](../architecture/01-system.md#7-quyền-sở-hữu-dữ-liệu)).
- **Class công khai duy nhất:** mỗi module export đúng một class trong `services/<module>.service.ts` (`CatalogService`, `InventoryService`, `VoucherService`), chỉ chứa hàm module khác cần. Service cho bề mặt đặt tên riêng (ví dụ `admin-inventory.service.ts`) và không export. `AuthModule` export thêm `PassportModule` cho guard JWT của mọi module.
- Module A chỉ import của module B đúng hai file: `#src/modules/<b>/<b>.module.js` và `#src/modules/<b>/services/<b>.service.js`.
- Hàm công khai đặt tên theo việc nghiệp vụ, chỉ đụng bảng của module chủ, trả `type` thuần (không Prisma, không DTO), ném lỗi từ bộ lỗi chung. Không thêm hàm khi chưa có module nào cần.
- **Chiều gọi một chiều, không vòng:**

  ```text
  checkout     ──> cart, catalog, inventory, voucher, user-profile, payment, fulfillment, returns-refunds, auth (guard)
  cart         ──> catalog, inventory, auth (guard)
  user-profile ──> auth, fulfillment
  catalog      ──> inventory
  returns-refunds ──> inventory, payment, auth (guard); đọc đơn qua Port `OrderDirectory` ghép ở `src/composition/`
  inventory, voucher, fulfillment ──> không gọi module nghiệp vụ nào
  ```

  Consumer hỏi thẳng module sở hữu dữ liệu, không nhờ module trung gian hỏi hộ. Khi module dưới cần báo ngược lên, dùng domain event qua outbox ([04-data-flows.md](../architecture/04-data-flows.md)).

- **Giữa các feature cùng module:** feature X chỉ được import `models/`, `api/` và **đúng một file** `services/<y>.service.ts` của feature Y (service công khai của Y); không import `services/contracts/`, `data/` hay file `services/` nào khác của Y. Cần dữ liệu của Y thì gọi service đó.
- Checkout tạm sở hữu `checkout_quotes`, `orders`, `order_items` đến khi có module `ordering`.

## 8. Giới hạn kích thước file

- Mục tiêu khoảng **150** dòng, giới hạn cứng **200** dòng mỗi file (không đếm dòng trống và comment); `max-lines` chặn. Vượt thì tách theo trách nhiệm, không tách chỉ để đạt con số.
- **Miễn:** code sinh tự động (`src/generated/`) và file test (`*.spec.ts`, `*.e2e-spec.ts`). Ngoại lệ cho một file cụ thể chỉ khi có comment giải thích lý do ngay trong file.

## 9. Bộ luật lint

> Luật 1–6 và 8 áp dụng tự động cho mọi thư mục dưới `src/modules/` (script đọc danh sách module từ ổ đĩa; feature của module nhiều feature khai báo trong `MODULE_FEATURES`). Luật 7 áp dụng cho toàn `src/`.

Cấu hình bằng `no-restricted-imports` và `max-lines` của oxlint, sinh bởi `scripts/generate-oxlint-boundaries.ts` (không sửa tay phần sinh trong `oxlint.json`).

1. `models/` không import `@nestjs/**`, `#src/infrastructure/**`, `#src/generated/**`.
2. `services/` không import `#src/generated/**`, `PrismaService`, `nestjs-cls`/`@nestjs-cls/**`, adapter trong `data/`; chỉ được import port dùng chung `#src/infrastructure/**/*.port.js`. Spec trong `services/` (`*.spec.ts`) được import thêm adapter `data/` của chính scope, `#src/infrastructure/**` và `#src/generated/**` (để chạy adapter thật trên Prisma client giả); vẫn cấm `PrismaService` và `nestjs-cls`.
3. `models/` và `services/` không import HTTP exception của `@nestjs/common`.
4. `admin/`, `storefront/`, `api/` không import `PrismaService` hay `#src/generated/**`.
5. Module A chỉ import của module B hai file nêu ở §7.
6. Trong cùng module, feature X chỉ import `models/`, `api/` và `services/<y>.service.js` của feature Y; cấm `services/contracts/`, `data/` và các file `services/` khác.
7. `max-lines` 200 (bỏ dòng trống và comment; miễn `src/generated/**` và file test); cấm import tương đối `./`, `../` trong `src/` (trừ `src/generated/`) để không lách được luật 5 và 6.
8. `utils/` không import `api/`, `admin/`, `storefront/` hay `data/` của chính module hoặc feature (ADR 0029 luật 4); `utils/` vẫn chịu luật 5, 6 và cấm import tương đối.

**Bảng `users`:** luật R17 của `npm run conventions:check` (không thuộc oxlint) chỉ cho `auth` và `user-profile` gọi delegate `user` của Prisma hoặc SQL thô trên `users`; miễn `prisma/seed.ts`, `prisma/seed-admin.ts`, file spec và `src/generated/`. R17 quét `src/` và `prisma/` (không quét `test/`). Giới hạn, chỉ kiểm bằng review: không phân biệt cột giữa hai module; không bắt truy cập qua quan hệ (`include`, `connect`); không bắt delegate đã destructure (`const { user } = tx`).

**Lộ trình:** luật 1–6 và 8 mức `error` cho mọi module; không dùng mức warning. Script báo lỗi và thoát mã khác 0 khi có thư mục tên cũ (`application/`, `domain/`, `infrastructure/`, `presentation/`) dưới `src/modules/`. Luật 7 `max-lines` mức `error` ngay, kèm danh sách tạm các file đang vượt; mỗi PR tách file xoá file khỏi danh sách. Cấm import tương đối: `error` ngay. Điều công cụ không biểu đạt được (ví dụ một Port có phải "gom nhóm use case liên quan") chỉ kiểm bằng review.

## 10. Ví dụ: Category

[`src/modules/catalog/category/`](../../../src/modules/catalog/category/) là ví dụ cấu trúc nhiều tầng đầy đủ nhất: `models/{image,tree}/`, `services/contracts/`, `data/{prisma,translation}/`, `admin/`, `storefront/`, `testing/` và Core/Admin/Storefront Nest module (một trong số ít module đủ điều kiện tách). Khi code và tài liệu khác nhau, code là sự thật; cập nhật cây ở `01-system.md` trong cùng PR đổi cấu trúc.
