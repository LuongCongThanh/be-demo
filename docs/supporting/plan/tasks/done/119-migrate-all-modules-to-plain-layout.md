---
status: done
pr: #281
blocked-by: []
---

# Chuyển mọi module còn lại sang bố cục thư mục của `auth` trong một lần

## Yêu cầu

**Blocked by:** —

**Nguồn:** [ADR 0024](../../../../canonical/adr/0024-plain-names-for-module-layer-folders.md), [ADR 0029](../../../../canonical/adr/0029-module-helper-files-grouped-by-kind.md). Chủ dự án chốt ngày 2026-12-14: bỏ cách "chuyển dần khi Ticket chạm tới", chuyển hết trong một lần.

### Vấn đề

`auth` và `administration` đã dùng tên mới (`api/`, `services/`, `services/contracts/`, `models/`, `data/`, `utils/`, `testing/`). Các module còn lại vẫn dùng tên cũ (`presentation/`, `application/`, `application/ports/`, `domain/`, `infrastructure/`). Vì thế repo đang có hai bộ tên, và lint generator phải hỗ trợ cả hai.

### Đã chốt

| #   | Quyết định                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Một Ticket, một PR, một commit. Chuyển hết các module ở mục Cây thư mục.                                                                                                                                                             |
| 2   | Chỉ dời file và sửa import. Không đổi tên class, không tách file, không sửa logic, không đổi API, DB hay OpenAPI. Không gộp [Ticket 56](../wontfix/56-application-boundary-cleanup.md) vào PR này.                                   |
| 3   | Dời bằng `git mv` để giữ lịch sử file.                                                                                                                                                                                               |
| 4   | Dời file phụ trợ theo ADR 0029: `*.decorator.ts` vào `<lớp>/decorators/`, `*.mapper.ts` vào `<lớp>/mappers/`, `*.util.ts` vào `utils/` ở gốc module (hiện các module chưa chuyển không có file `*.util.ts` nào).                     |
| 5   | Chia `data/` theo công nghệ khi module dùng từ hai công nghệ trở lên: `payment` (`prisma/`, `gateways/`) và `catalog/category` (`prisma/`, `translation/`).                                                                          |
| 6   | Fake và provider dùng cho test đặt ở `<module>/testing/` (với `catalog` là `<feature>/testing/`), giống `auth/testing/`.                                                                                                             |
| 7   | Spec đặt cạnh file mà nó test. Spec test service (chạy adapter thật trên Prisma mock) chuyển từ `infrastructure/` sang `services/` và giữ đuôi `.spec.ts`. Spec test adapter ở lại trong `data/`. Không spec nào chuyển vào `test/`. |
| 8   | Sau khi chuyển xong: gỡ bộ tên cũ khỏi lint generator và cho lint báo lỗi khi có thư mục tên cũ. Cập nhật tài liệu.                                                                                                                  |

### Bảng đổi tên

| Cũ                                                | Mới                                                     |
| ------------------------------------------------- | ------------------------------------------------------- |
| `presentation/` (kể cả file để phẳng)             | `api/` (`api/controllers/`, `api/dto/`, `api/mappers/`) |
| `application/`                                    | `services/`                                             |
| `application/ports/`                              | `services/contracts/`                                   |
| `application/testing/`, `infrastructure/testing/` | `testing/` ở gốc module hoặc feature                    |
| `domain/`                                         | `models/` (phẳng, không `models/models/`)               |
| `infrastructure/`                                 | `data/`                                                 |
| `admin/`, `storefront/`                           | giữ nguyên                                              |

Luật để phẳng hay chia nhóm (ADR 0024): `services/` để phẳng khi có từ 8 service trở xuống, và không module nào vượt 8, nên mọi `services/` đều phẳng. `models/` chỉ có thư mục con khi một chủ đề có từ 2 file trở lên.

## Cây thư mục sau khi chuyển

`administration` và `auth` không đổi. `catalog/README.md`, các file `*.module.ts` và `admin/`, `storefront/` (trừ những file được ghi rõ bên dưới) giữ nguyên chỗ.

### `inventory`

```text
inventory/
├── inventory.module.ts
├── admin/
│   ├── controllers/inventory.controller.ts
│   └── dto/inventory.dto.ts
├── services/                                   ← application/
│   ├── inventory.service.ts                    # cửa công khai
│   ├── admin-inventory.service.ts
│   ├── admin-inventory.service.spec.ts
│   └── contracts/inventory.repository.ts       ← application/ports/
├── models/inventory.model.ts                   ← domain/
└── data/prisma-inventory.repository.ts         ← infrastructure/
```

### `voucher`

```text
voucher/
├── voucher.module.ts
├── admin/
│   ├── controllers/admin-voucher.controller.ts
│   └── dto/  (5 DTO, giữ nguyên)
├── services/
│   ├── voucher.service.ts                      # cửa công khai
│   ├── admin-voucher.service.ts
│   └── contracts/voucher.repository.ts
├── models/
│   ├── voucher.model.ts
│   ├── voucher-rules.ts
│   └── voucher-status.ts
└── data/
    ├── prisma-voucher.repository.ts
    └── voucher-status-where.ts
```

### `cart`

```text
cart/
├── cart.module.ts
├── storefront/
│   ├── controllers/cart.controller.ts
│   ├── decorators/                             ← storefront/controllers/ (ADR 0029)
│   │   ├── cart-session.decorator.ts
│   │   └── cart-session.decorator.spec.ts
│   └── dto/
│       ├── cart.dto.ts
│       └── cart-response.dto.ts
├── services/
│   ├── cart.service.ts                         # cửa công khai
│   ├── cart.service.spec.ts
│   ├── cart-merge.service.ts
│   ├── cart-view.service.ts
│   └── contracts/cart.repository.ts
├── models/
│   ├── cart.model.ts
│   └── cart-view.ts
└── data/prisma-cart.repository.ts
```

### `checkout`

```text
checkout/
├── checkout.module.ts
├── storefront/
│   ├── controllers/checkout.controller.ts
│   ├── dto/  (4 DTO, giữ nguyên)
│   ├── guards/optional-customer-auth.guard.ts
│   └── mappers/checkout-response.mapper.ts
├── services/
│   ├── checkout-calculator.service.ts
│   ├── checkout-quote.service.ts
│   ├── place-cod-order.service.ts
│   ├── checkout.spec.ts
│   └── contracts/
│       ├── checkout-quote.repository.ts
│       └── order.repository.ts
├── models/
│   ├── checkout.model.ts
│   ├── checkout-input.ts
│   ├── checkout-pricing.ts
│   └── checkout-pricing.spec.ts
└── data/
    ├── checkout-prisma.ts
    ├── prisma-checkout-quote.repository.ts
    └── prisma-order.repository.ts
```

### `user-profile`

```text
user-profile/
├── user-profile.module.ts
├── api/                                        ← presentation/ (/me dùng chung 2 bề mặt)
│   ├── controllers/me.controller.ts
│   └── dto/
│       ├── me-response.dto.ts
│       └── update-me.dto.ts
├── admin/
│   ├── controllers/admin-staff.controller.ts
│   ├── dto/  (5 DTO, giữ nguyên)
│   └── mappers/staff-response.mapper.ts
├── storefront/
│   ├── controllers/me-addresses.controller.ts
│   ├── dto/  (2 DTO, giữ nguyên)
│   └── mappers/customer-address-response.mapper.ts
├── services/
│   ├── customer-profile.service.ts         (+ .spec.ts)
│   ├── my-account.service.ts               (+ .spec.ts)
│   ├── staff-account.service.ts            (+ .spec.ts)
│   ├── staff-invitation.service.ts         (+ .spec.ts)
│   ├── staff-status.service.ts             (+ .spec.ts)
│   └── contracts/
│       ├── customer-profile.repository.ts
│       └── staff-account.repository.ts
├── models/
│   ├── customer-profile.model.ts
│   ├── staff-account.model.ts
│   └── staff-account-rules.ts
├── data/
│   ├── prisma-customer-profile.repository.ts
│   └── prisma-staff-account.repository.ts
└── testing/                                    ← application/testing/
    ├── profile-test-fakes.ts
    └── staff-test-fakes.ts
```

### `payment` (chia `data/` theo công nghệ)

```text
payment/
├── payment.module.ts
├── services/
│   ├── payment.service.ts                      # cửa công khai
│   ├── payment.service.spec.ts
│   └── contracts/
│       ├── payment-gateway.client.ts
│       └── payment.repository.ts
├── models/
│   ├── payment.model.ts
│   └── payment-window.ts
└── data/
    ├── prisma/
    │   ├── payment-prisma.ts
    │   └── prisma-payment.repository.ts
    └── gateways/
        ├── configured-payment-gateways.ts
        ├── payment-gateway-config.ts           (+ .spec.ts)
        ├── gateway-http.ts
        ├── gateway-signature.ts
        ├── momo/
        │   ├── momo.gateway.ts                 (+ .spec.ts)
        │   └── momo-protocol.ts
        └── vnpay/
            ├── vnpay.gateway.ts                (+ .spec.ts)
            └── vnpay-protocol.ts
```

### `catalog` (gốc dùng chung)

```text
catalog/
├── catalog.module.ts
├── README.md
├── services/
│   ├── catalog.service.ts                      # cửa công khai
│   └── contracts/purchasable-variant.repository.ts
├── models/purchasable-variant.model.ts
├── data/prisma-purchasable-variant.repository.ts
├── category/        (bên dưới)
├── pricing/         (bên dưới)
├── product/         (bên dưới)
└── product-option/  (bên dưới)
```

### `catalog/product-option`

```text
product-option/
├── api/dto/                                    ← presentation/ (DTO dùng chung 2 bề mặt)
│   ├── color-response.dto.ts
│   ├── option-summary.dto.ts
│   └── size-response.dto.ts
├── admin/
│   ├── controllers/admin-product-option.controller.ts
│   ├── decorators/option-code.decorator.ts     ← admin/dto/ (ADR 0029)
│   └── dto/  (4 DTO, giữ nguyên)
├── storefront/controllers/product-option.controller.ts
├── services/
│   ├── product-option.service.ts
│   ├── product-option.service.spec.ts          ← infrastructure/
│   └── contracts/product-option.repository.ts
├── models/product-option.model.ts
└── data/prisma-product-option.repository.ts
```

### `catalog/pricing`

```text
pricing/
├── admin/
│   ├── controllers/admin-sale-price.controller.ts
│   └── dto/  (3 DTO, giữ nguyên)
├── services/
│   ├── pricing.service.ts
│   ├── admin-sale-price.service.ts
│   ├── admin-sale-price.service.spec.ts        ← infrastructure/
│   └── contracts/sale-price.repository.ts
├── models/
│   ├── sale-price.model.ts
│   └── sale-price-status.ts
└── data/
    ├── active-sale-prices.ts
    └── prisma-sale-price.repository.ts
```

### `catalog/product`

```text
product/
├── api/                                        ← presentation/ (file để phẳng, nay chia theo loại)
│   ├── dto/
│   │   ├── image-response.dto.ts
│   │   ├── presigned-image-upload-response.dto.ts
│   │   ├── product-response.dto.ts
│   │   └── variant-response.dto.ts
│   └── mappers/
│       ├── product-image.mapper.ts
│       └── variant-response.mapper.ts
├── admin/
│   ├── controllers/admin-product.controller.ts
│   └── dto/  (13 file, giữ nguyên)
├── storefront/
│   ├── controllers/product.controller.ts
│   └── dto/  (5 DTO, giữ nguyên)
├── services/
│   ├── product.service.ts
│   ├── product.service.spec.ts                 ← infrastructure/
│   ├── admin-product.service.ts
│   ├── admin-product.service.spec.ts           ← infrastructure/
│   ├── admin-product.service-lifecycle.spec.ts ← infrastructure/
│   ├── admin-product-image.service.ts
│   ├── admin-product-image.service.spec.ts     ← infrastructure/
│   ├── admin-product-variant.service.ts
│   └── contracts/
│       ├── product.repository.ts
│       ├── product-image.repository.ts
│       └── product-storefront.repository.ts
├── models/
│   ├── product.model.ts
│   ├── product.constants.ts
│   ├── product-image.constants.ts
│   └── product-search.ts
├── data/
│   ├── product-prisma.ts
│   ├── product-search.query.ts
│   ├── prisma-product.repository.ts
│   ├── prisma-product-image.repository.ts
│   └── prisma-product-storefront.repository.ts
└── testing/product-test-services.ts            ← infrastructure/testing/
```

### `catalog/category` (làm phẳng `models/`, chia `data/` theo công nghệ)

```text
category/
├── category.module.ts
├── category-core.module.ts
├── admin/                                      (giữ nguyên, kể cả admin-category.module.ts)
├── storefront/                                 (giữ nguyên, kể cả storefront-category.module.ts)
├── services/
│   ├── category.service.ts                     (+ .spec.ts)
│   ├── category-language.service.ts
│   ├── category-language-race.spec.ts          ← infrastructure/
│   ├── category-translation.service.ts         (+ .spec.ts)
│   ├── admin-category.service.ts
│   ├── admin-category.service.spec.ts          ← infrastructure/
│   ├── admin-category-content.service.spec.ts  ← infrastructure/
│   ├── admin-category-removal.service.spec.ts  ← infrastructure/
│   ├── admin-category-image.service.ts         (+ .spec.ts)
│   ├── admin-category-translation.service.ts
│   ├── admin-category-translation.service.spec.ts ← infrastructure/
│   └── contracts/
│       ├── category.repository.ts
│       ├── category-language.repository.ts
│       ├── category-translation.repository.ts
│       ├── category-translation-job.repository.ts
│       └── category-translator.port.ts
├── models/
│   ├── category.model.ts                       ← domain/models/
│   ├── category-errors.ts                      ← domain/errors/
│   ├── category-locale.ts                      ← domain/localization/
│   ├── image/
│   │   ├── category-image.constants.ts
│   │   └── category-image-slot.enum.ts
│   └── tree/
│       ├── category-tree.ts
│       └── category-tree.spec.ts
├── data/
│   ├── prisma/
│   │   ├── category-prisma-selects.ts
│   │   ├── prisma-category.repository.ts
│   │   ├── prisma-category-language.repository.ts
│   │   ├── prisma-category-translation.repository.ts
│   │   └── prisma-category-translation-job.repository.ts
│   └── translation/
│       ├── category-translation.client.ts
│       └── category-translation.client.spec.ts
└── testing/category-test-providers.ts          ← infrastructure/testing/
```

## Các bước

Mọi bước nằm trong một commit. Thứ tự dưới đây chỉ để dễ làm.

1. **Dời file.** Với mỗi module theo thứ tự `inventory` → `voucher` → `cart` → `checkout` → `user-profile` → `payment` → `catalog` (gốc, `product-option`, `pricing`, `product`, `category`), dùng `git mv` để dời từng file về đúng chỗ trong cây ở trên.
2. **Sửa import.** Thay mọi đường dẫn `#src/modules/...` cũ trong `src/` và `test/`. Ngoài `src/modules/`, các file sau đang import đường dẫn cũ: `test/support/create-test-app.ts`, `test/admin/catalog/categories.e2e-spec.ts`, `test/shared/catalog/categories.e2e-spec.ts`, `test/system/category-leaf-race.e2e-spec.ts`, `test/system/stock-count-confirm-race.e2e-spec.ts`, `scripts/oxlint-boundaries/boundaries.spec.ts`. Sau khi sửa, lệnh `grep -rE "modules/[a-z-]+(/[a-z-]+)?/(application|domain|infrastructure|presentation)/" src test scripts` không còn kết quả nào.
3. **Gỡ bộ tên cũ khỏi lint.** Trong `scripts/generate-oxlint-boundaries.ts`:
   - Bỏ bảng đối chiếu tên cũ, `listPlainLayout` và tham số `plainLayout`. Mọi scope chỉ dùng tên mới.
   - Bỏ tên cũ trong lời nhắn của luật (ví dụ đổi "Luật 2: application/ (services/)" thành "Luật 2: services/").
   - Thêm một bước kiểm: nếu một scope trong `src/modules/` có thư mục `application/`, `domain/`, `infrastructure/` hoặc `presentation/` thì `npm run lint:boundaries:check` báo lỗi và kết thúc với mã khác 0.
   - Chạy `npm run lint:boundaries` để sinh lại `oxlint.json`. Sửa các probe trong `scripts/oxlint-boundaries/boundaries.spec.ts` cho khớp tên mới, và thêm một probe cho bước kiểm thư mục tên cũ.
4. **Cập nhật tài liệu.** Sửa trong cùng commit:
   - `docs/canonical/conventions/module-architecture-conventions.md` và `.claude/rules/module-architecture.md`: chỉ giữ tên mới. Bỏ đoạn "ADR 0024 renames… one module at a time". Thay câu "DB-backed tests…" bằng luật 7 của Ticket này. Sửa đường dẫn cửa công khai thành `#src/modules/<b>/services/<b>.service.js`.
   - Chạy `npm run agents:sync` để các bản sao của rule ở `.github/instructions/` khớp lại, rồi `npm run agents:check`.
   - `docs/canonical/architecture/01-system.md` §9, cùng `docs/canonical/architecture/modules/*.md`, `05-auth-security.md`, `12-configuration.md`, `docs/canonical/conventions/error-logging-conventions.md`, `docs/canonical/testing/strategy.md` và `docs/supporting/guides/api-crud-walkthrough.md`: đổi mọi đường dẫn cũ sang đường dẫn mới.
   - Các Ticket còn mở có nhắc đường dẫn cũ (`todo/55-checkout-transaction-hardening.md`, `todo/88-inventory-reservation-rows.md`): đổi sang đường dẫn mới.
   - ADR 0015, 0024, 0029, mục Trạng thái triển khai: ghi là mọi module đã chuyển, `implementation: done` (ADR 0015 vẫn `partial` vì còn Ticket 56).
   - Không sửa `docs/supporting/archive/`, `tasks/done/`, `tasks/wontfix/`, `docs/supporting/reports/` và `.delivery/`, vì đó là bản ghi lịch sử.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint`, `npm run lint:boundaries:check`, `npm test`.
- `npx vitest run scripts/oxlint-boundaries`.
- `npm run test:e2e` chạy trên DB `be_demo_test` ở máy local.
- Số test mà `npm test` chạy bằng đúng con số trước khi chuyển, tức là không spec nào bị bỏ sót khi dời.
- OpenAPI không đổi: chạy `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`.

### Tiêu chí hoàn tất

- [x] Không còn thư mục `application/`, `domain/`, `infrastructure/` hay `presentation/` nào dưới `src/modules/`. Cây thư mục khớp với mục Cây thư mục sau khi chuyển.
- [x] Mọi `*.decorator.ts` nằm trong `decorators/`, mọi `*.mapper.ts` nằm trong `mappers/`, mọi fake dùng cho test nằm trong `<module>/testing/` hoặc `<feature>/testing/`.
- [x] `payment/data/` chia thành `prisma/` và `gateways/{momo,vnpay}/`. `catalog/category/data/` chia thành `prisma/` và `translation/`. `catalog/category/models/` không còn `models/`, `errors/` hay `localization/` lồng bên trong.
- [x] Lint generator không còn tên cũ, và báo lỗi khi có người tạo lại thư mục tên cũ.
- [x] Mọi lệnh ở mục Kiểm tra đều đạt. Số test không đổi. OpenAPI không đổi.
- [x] Tài liệu ở bước 4 đã cập nhật. Lệnh `grep -rE "modules/[a-z-]+(/[a-z-]+)?/(application|domain|infrastructure|presentation)/" docs .claude .github AGENTS.md` chỉ còn kết quả trong các thư mục lịch sử đã liệt kê ở bước 4.

## Kết quả

- 160 file của 7 module dời bằng `git mv` theo cây của Ticket; diff trong `src/` ngoài đổi tên chỉ có dòng import.
- `scripts/generate-oxlint-boundaries.ts` chỉ còn tên thư mục mới; `lint:boundaries` báo lỗi và thoát `1` khi có thư mục tên cũ.
- Lệch Ticket đã được duyệt: spec trong `services/` được import adapter thật; `payment-gateway.client.ts` đổi thành `payment-gateway.port.ts`, giữ tên class.
- ADR 0024 và 0029 sang `implementation: done`; ADR 0015 vẫn `partial`. Tài liệu chuẩn và `.claude/rules/` đã bỏ đường dẫn cũ.
- Kiểm: unit 796/796 (789 cũ + 7 test mới của lint generator), e2e 375/375 (6 skip có sẵn), OpenAPI không đổi; CI PR #281 pass.
