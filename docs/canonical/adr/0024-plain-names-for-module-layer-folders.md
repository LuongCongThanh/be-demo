---
status: accepted
date: 2026-12-08
implementation: done
supersedes: []
superseded-by: [0029]
---

# Đặt tên thư mục lớp trong module bằng từ thông dụng, gom theo nhóm việc và theo công nghệ khi module lớn

## Bối cảnh

[ADR 0015](./0015-one-layered-architecture-for-every-module.md) cho mọi module cùng một bộ thư mục lớp: `domain/`, `application/` (có `ports/`), `infrastructure/`, `presentation/`, `admin/`, `storefront/`. Khi đọc lại `auth` sau [ADR 0023](./0023-split-identity-into-auth-and-user-profile.md), chủ dự án thấy cây thư mục khó hiểu vì ba lý do:

- `domain`, `application`, `infrastructure` là thuật ngữ kiến trúc, không tự nói thư mục chứa gì. Các nguồn tham khảo cũng không thống nhất nghĩa: SpaceDev NestJS guidelines dùng `application/` cho controller và DTO, còn repo này dùng nó cho service.
- `src/modules/<m>/infrastructure/` trùng tên với `src/infrastructure/` (Mail, Storage, AuditLog, database dùng chung), nên đọc đường dẫn dễ nhầm.
- Module lớn để phẳng quá nhiều file: `auth/application/` có 14 service trộn bốn nhóm việc, `payment/infrastructure/` có 10 file trộn Prisma, MoMo và VNPay.

Nguồn tham khảo đã xem: [SpaceDev NestJS guidelines](https://spaceuy.github.io/nest-js-guidelines/docs/architecture/2_project-structure.html) (chia theo lớp, adapter chia theo công nghệ), [Sairyss/domain-driven-hexagon](https://github.com/Sairyss/domain-driven-hexagon) (chia theo use case, "group files by their behavior that changes together"), [brocoders/nestjs-boilerplate](https://brocoders.github.io/nestjs-boilerplate/architecture.html) và [awesome-nest-boilerplate](https://narhakobyan.github.io/awesome-nest-boilerplate/architecture.html).

## Quyết định

Giữ nguyên kiến trúc của ADR 0015 (Hexagonal, port là `abstract class`, phụ thuộc đi vào trong, luật lint ranh giới). Chỉ đổi tên thư mục và cách xếp file trong module.

### Đổi tên thư mục

| Cũ                   | Mới                   | Chứa gì                                                                 | Tên Hexagonal tương ứng |
| -------------------- | --------------------- | ----------------------------------------------------------------------- | ----------------------- |
| `presentation/`      | `api/`                | Cửa HTTP dùng chung cho cả hai bề mặt: controller, DTO, guard, strategy | inbound adapter         |
| `admin/`             | `admin/`              | Cửa HTTP của Back-office (không phải Vai trò Admin)                     | inbound adapter         |
| `storefront/`        | `storefront/`         | Cửa HTTP của Storefront                                                 | inbound adapter         |
| `application/`       | `services/`           | Các việc hệ thống làm (use case)                                        | application layer       |
| `application/ports/` | `services/contracts/` | Hợp đồng mà `data/` phải thực hiện                                      | port                    |
| `domain/`            | `models/`             | Dữ liệu và quy tắc nghiệp vụ thuần                                      | domain layer            |
| `infrastructure/`    | `data/`               | Prisma, cổng thanh toán, Google và các hệ thống ngoài khác              | outbound adapter        |

### Luật đặt chỗ (7 luật)

Ba loại thư mục con (`services/<nhóm>/`, `data/<công nghệ>/`, thư mục con trong `models/`) chỉ tạo khi module đủ lớn, nên module nhỏ vẫn để phẳng.

| #   | Luật                                                                                                                                                                                                                              | Lấy từ                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 1   | Mỗi module là một khái niệm nghiệp vụ (`auth`, `cart`, `payment`...)                                                                                                                                                              | cả 3 nguồn              |
| 2   | Trong module chỉ có các thư mục cố định: `api/` (cửa dùng chung), `admin/` và `storefront/` (cửa theo bề mặt), `services/`, `models/`, `data/`. Thay bởi [ADR 0029](./0029-module-helper-files-grouped-by-kind.md): thêm `utils/` | khung hiện tại, đổi tên |
| 3   | `services/` để phẳng khi có từ 8 service trở xuống. Nhiều hơn thì gom theo nhóm việc: `services/<nhóm>/`                                                                                                                          | Sairyss                 |
| 4   | File dùng chung cho nhiều nhóm thì đặt ở gốc `services/`, bao gồm `<module>.service.ts` (cửa công khai) và `contracts/`. Util (`*.util.ts`) chuyển sang `utils/` theo ADR 0029                                                    | —                       |
| 5   | `data/` để phẳng khi module chỉ dùng Prisma. Có từ hai công nghệ trở lên thì chia `data/<công nghệ>/`                                                                                                                             | SpaceDev                |
| 6   | `models/` để phẳng, không lồng `models/models/`. Chỉ tạo thư mục con khi một chủ đề có từ 2 file trở lên (category đang có `image/`, `tree/`)                                                                                     | cả 3 nguồn              |
| 7   | Spec đặt cạnh file nó test. Fake và provider dùng chung cho test đặt trong `testing/` ở gốc module (hoặc feature của `catalog`), như `auth/testing/` (sửa ngày 2026-12-14, trước là `data/testing/`)                              | NestJS mặc định         |

### Module lớn: `auth` (áp dụng luật 3, 4, 5)

```text
auth/
├── auth.module.ts
├── api/                                    # cửa dùng chung 2 bề mặt: /auth/*
│   ├── controllers/
│   │   ├── auth.controller.ts              # login, register, refresh, logout, me, google
│   │   ├── password.controller.ts          # forgot, reset, đổi mật khẩu  (tách ra, vì file cũ 192/200 dòng)
│   │   └── refresh-token-cookie.ts         # helper chỉ controller dùng (ADR 0029: chuyển sang utils/)
│   ├── dto/                                # 12 DTO, giữ nguyên
│   └── guards/
│       ├── email-throttler.guard.ts
│       └── jwt.strategy.ts                 # gom vào đây, không để lẻ ở gốc
├── admin/                                  # cửa Back-office: quản lý Vai trò
│   ├── controllers/admin-role.controller.ts
│   ├── dto/  (6)
│   └── mappers/role-response.mapper.ts
├── services/
│   ├── auth.service.ts                     # cửa công khai cho module khác (lint bắt buộc đặt ở đây)
│   ├── token.service.ts                    # dùng chung: login, signup, password
│   ├── send-best-effort.util.ts            # dùng chung: signup, password (ADR 0029: chuyển sang utils/)
│   ├── contracts/
│   │   ├── account.repository.ts
│   │   ├── auth-token.repository.ts
│   │   ├── google-identity.verifier.ts
│   │   └── role.repository.ts
│   ├── login/
│   │   ├── session.service.ts              # login, refresh, logout
│   │   ├── session-issuer.service.ts       # ký JWT + refresh token
│   │   ├── google-login.service.ts
│   │   └── current-account.service.ts      # GET /auth/me
│   ├── signup/
│   │   ├── registration.service.ts
│   │   └── email-verification.service.ts
│   ├── password/
│   │   ├── password.service.ts             # hash/verify argon2
│   │   └── password-reset.service.ts
│   └── roles/
│       ├── role.service.ts                 ← access.service.ts
│       ├── role-assignment.service.ts      ← account-role.service.ts
│       └── role-claims.service.ts          ← access-claims.service.ts
├── models/
│   ├── account.model.ts
│   ├── auth-token.model.ts
│   ├── role.model.ts
│   ├── auth-rules.ts
│   └── role-rules.ts
└── data/
    ├── prisma/
    │   ├── prisma-account.repository.ts
    │   ├── prisma-auth-token.repository.ts
    │   └── prisma-role.repository.ts
    └── google/
        └── google-oauth-identity.verifier.ts
```

Muốn sửa luồng đăng nhập, mở `services/login/`. Muốn sửa phần Vai trò, mở `services/roles/`.

Đi kèm trong `auth`: class `SessionIssuer` đổi thành `SessionIssuerService`; hằng `ACCOUNT_NOT_FOUND` chuyển từ `role-rules.ts` sang `auth-rules.ts`.

### Module nhiều công nghệ: `payment` (luật 5)

Hiện `payment/infrastructure/` có 10 file trộn lẫn Prisma, MoMo và VNPay. Sau khi chia:

```text
payment/data/
├── prisma/
│   ├── payment-prisma.ts
│   └── prisma-payment.repository.ts
└── gateways/
    ├── configured-payment-gateways.ts      # dùng chung cho các cổng
    ├── payment-gateway-config.ts
    ├── gateway-http.ts
    ├── gateway-signature.ts
    ├── momo/
    │   ├── momo.gateway.ts
    │   └── momo-protocol.ts
    └── vnpay/
        ├── vnpay.gateway.ts
        └── vnpay-protocol.ts
```

`catalog/category/data/` làm tương tự: `prisma/` (4 repository cùng file select) và `translation/` (`category-translation.client.ts`).

### Module nhỏ: `cart` (giữ phẳng)

```text
cart/
├── cart.module.ts
├── storefront/{controllers,dto}/
├── services/        cart.service.ts · cart-merge.service.ts · cart-view.service.ts · contracts/cart.repository.ts
├── models/          cart.model.ts · cart-view.ts
└── data/            prisma-cart.repository.ts
```

### Test của service đang nằm sai chỗ

Trong `catalog/product/infrastructure/` và `catalog/category/infrastructure/` có các file `admin-product.service.spec.ts`, `admin-category.service.spec.ts`... Đây là test của service nhưng lại nằm trong thư mục adapter, vì chúng chạy service cùng adapter Prisma thật. Prisma client bên dưới là mock, không phải database, nên chúng vẫn là unit test mà `npm test` chạy. Khi đổi tên, chuyển chúng về cạnh service trong `services/` và giữ đuôi `.spec.ts` (sửa ngày 2026-12-14: bản trước ghi nhầm là chúng dùng database và đặt đuôi `*.integration.spec.ts`).

## Các phương án đã cân nhắc

- **Giữ tên cũ, chỉ thêm tài liệu giải thích**: rẻ nhất, nhưng không gỡ được việc trùng tên với `src/infrastructure/` và vẫn phải tra tài liệu mới hiểu cây.
- **Xếp theo use case như Sairyss/domain-driven-hexagon** (`commands/create-user/` chứa controller, service, DTO): một việc nằm trọn một thư mục, nhưng cần CQRS, phá vỡ cách tách cửa `admin/` và `storefront/`, và phải viết lại toàn bộ luật lint. Quá nặng cho quy mô hiện tại; chỉ lấy ý gom theo nhóm việc vào `services/<nhóm>/`.
- **Theo SpaceDev** (`application/` = HTTP, `domain/` chứa cả service và port, `infrastructure/adapters/<công nghệ>/`): vẫn dùng ba tên khó hiểu và đảo nghĩa `application/` so với repo này. Chỉ lấy ý chia adapter theo công nghệ.
- **`adapters/` hoặc `persistence/` thay cho `data/`**: `adapters/` vẫn là thuật ngữ; `persistence/` không bao được cổng thanh toán và Google.

## Hệ quả

- Người quen Hexagonal/DDD sẽ tìm `domain/` và `infrastructure/`; bảng đối chiếu ở mục Quyết định và trong [module-architecture-conventions.md](../conventions/module-architecture-conventions.md) bù lại.
- Ban đầu chuyển dần: module nào có tính năng đụng tới thì mới đổi. Ngày 2026-12-14 chủ dự án đổi thành chuyển mọi module còn lại trong một PR ([Ticket 119](../../supporting/plan/tasks/todo/119-migrate-all-modules-to-plain-layout.md)), để repo chỉ còn một bộ tên. Sau Ticket đó, lint báo lỗi khi có thư mục tên cũ.
- `scripts/generate-oxlint-boundaries.ts` áp bảy luật lint cho tên mới, và báo lỗi khi dưới `src/modules/` có thư mục tên cũ (`application/`, `domain/`, `infrastructure/`, `presentation/`). Thư mục nhóm trong `services/` không cần luật mới vì cùng một module. Spec trong `services/` được import adapter `data/` của chính scope để chạy service cùng adapter thật (luật 2 nới cho `*.spec.ts`). Trong thời gian chuyển dần, generator từng áp cùng luật cho cả hai bộ tên.
- Đổi tên file không đổi hành vi, API, database hay OpenAPI. Tách controller giữ nguyên `operationId` cũ để client sinh từ OpenAPI không phải đổi.
- Phần đặt tên thư mục của ADR 0015 được thay bằng ADR này; phần còn lại của ADR 0015 giữ nguyên.
- Cập nhật cùng PR: quy ước module, `.claude/rules/module-architecture.md`, cây thư mục ở [01-system.md](../architecture/01-system.md#9-cấu-trúc-thư-mục) §9 và các `modules/*.md`.

## Trạng thái triển khai

Đã chuyển: `src/modules/auth/` (cây như mục Quyết định; `PasswordController` tách khỏi `AuthController`). Từ [ADR 0029](./0029-module-helper-files-grouped-by-kind.md), util của `auth` nằm ở `utils/` và decorator `X-Client-Surface` ở `api/decorators/`, khác cây ở mục Quyết định.

Đã chuyển thêm: `administration`.

Mọi module còn lại đã chuyển trong [Ticket 119](../../supporting/plan/tasks/todo/119-migrate-all-modules-to-plain-layout.md): `user-profile`, `cart`, `checkout`, `inventory`, `payment` (kèm chia `data/prisma/` và `data/gateways/{momo,vnpay}/`), `voucher`, và phần gốc cùng các feature của `catalog` (kèm làm phẳng `category/models/`, chia `category/data/{prisma,translation}/`, chuyển các `*.service.spec.ts` trong `infrastructure/` về `services/`). Không còn thư mục tên cũ; lint chặn tạo lại.
