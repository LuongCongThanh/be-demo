# Convention: Coding Style & Naming (ecommerce project)

> 📖 Xem [README.md](README.md) để biết vị trí file này trong toàn bộ convention và thứ tự đọc.

Tài liệu này dành cho **dev trong team tự đọc và tự viết code**. Đọc xong, bạn biết: đặt tên file/class thế nào, khi nào tách file, import kiểu gì, và vì sao 1 vài quyết định ở đây (đặc biệt phần import alias) lại rắc rối hơn bình thường — vì đã thật sự thử và vấp phải bug trước khi chốt.

## 1. Đặt tên file

Kebab-case, hậu tố theo vai trò — đúng pattern đã dùng xuyên suốt `src/`:

| Vai trò    | Hậu tố                           | Ví dụ                        |
| ---------- | -------------------------------- | ---------------------------- |
| Module     | `.module.ts`                     | `auth.module.ts`             |
| Controller | `.controller.ts`                 | `auth.controller.ts`         |
| Service    | `.service.ts`                    | `token.service.ts`           |
| DTO        | `.dto.ts`                        | `create-resource.dto.ts`     |
| Guard      | `.guard.ts`                      | `ownership.guard.ts`         |
| Decorator  | `.decorator.ts`                  | `current-user.decorator.ts`  |
| Strategy   | `.strategy.ts`                   | `jwt.strategy.ts`            |
| Test       | `.spec.ts`                       | `token.service.spec.ts`      |
| E2E test   | `.e2e-spec.ts`                   | `auth-login.e2e-spec.ts`     |
| Mapper     | `.mapper.ts`                     | `variant-response.mapper.ts` |
| Hằng số    | `.constants.ts` / `.constant.ts` | `product.constants.ts`       |
| Enum       | `.enum.ts`                       | `product-sort.enum.ts`       |
| Middleware | `.middleware.ts`                 | `request-id.middleware.ts`   |
| Tiện ích   | `.util.ts`                       | `slug.util.ts`               |

Class bên trong file dùng PascalCase khớp tên file (`token.service.ts` → `TokenService`). Biến/instance dùng camelCase (`private readonly productService: ProductService`).

Thư mục thực thể trong module là kebab-case **số ít**, trùng tên resource trên URL ở dạng số ít: `product/`, `category/`, `product-option/`, `pricing/`. Tên file vẫn đầy đủ (không rút gọn vì đã có thư mục cha) để tìm bằng tên (Ctrl+P) không bị trùng: `product.service.ts`, không phải `service.ts`. File của bề mặt Back-office giữ tiền tố `admin-` để tìm nhanh và giữ tên class/`operationId` ổn định. Không suy ra route chỉ từ folder hoặc tên file: route do decorator của Controller quyết định, còn quyền được khai báo rõ bằng `@Authorize(Permission...)`.

Thứ tự ưu tiên khi phân vân hậu tố: có decorator Nest (`@Injectable`) → `.service.ts`; có decorator class-validator/Swagger → `dto/*.dto.ts`; hàm thuần không I/O → không hậu tố nếu là luật nghiệp vụ (`category-tree.ts`, `order-state-machine.ts`), `.mapper.ts` nếu chỉ đổi hình dạng dữ liệu; Persistence Port → `<tên>.repository.ts`, adapter → `prisma-<tên>.repository.ts`; port I/O khác → `<tên>.port.ts`.

**Vì sao kebab-case cho tên file và thư mục (không dùng `productService/`, `ProductService.ts`)?** Đây là quy ước được ghi lại ở đây, chưa có lint rule ép:

- Theo NestJS: `nest g service product-options` sinh ra `product-options/product-options.service.ts`; style guide chính thức của Nest cũng dùng kebab-case. camelCase chỉ dành cho **tên biến**, PascalCase cho **tên class**.
- Tránh bug phân biệt hoa/thường: Linux (CI, Docker) phân biệt hoa/thường trong đường dẫn còn macOS/Windows thì không — import `productService` vs `ProductService` chạy được ở máy dev nhưng vỡ trên CI. Toàn chữ thường thì không xảy ra.

## 2. Cấu trúc thư mục và test

Bộ khung thư mục trong module, vị trí file theo tầng/bề mặt và ranh giới module: [module-architecture-conventions.md §2](module-architecture-conventions.md#2-bộ-khung-thư-mục), [§7](module-architecture-conventions.md#7-ranh-giới-module-và-feature). Cây `src/`, thư mục dùng chung cấp ứng dụng (`common/`, `http/`, `security/`, `infrastructure/`) và quy tắc phụ thuộc giữa chúng: [02-modules.md §3–4](../architecture/02-modules.md#4-cấu-trúc-thư-mục). Không nhắc lại ở đây.

### 2.1 Test

`*.spec.ts` nằm **cạnh** file được test (mặc định của Nest), không tạo `__tests__/`. E2E nằm trong `test/`, xếp theo audience rồi theo domain:

```text
test/
├── admin/
├── storefront/
├── shared/       # luồng E2E đi qua nhiều audience
├── system/       # health, metrics, mail, seed, migration, race, versioning
└── support/      # helper dùng chung, không chứa test suite
```

Suite theo riêng một bề mặt API đặt dưới `admin/` hoặc `storefront/`; test bao phủ luồng qua cả hai đặt dưới `shared/`. Unit spec vẫn đi cùng source, không chuyển vào `test/`.

## 3. Barrel file (`index.ts`) — **cấm**

Không tạo file `index.ts` để re-export gộp nhiều module con. Mọi import phải trỏ thẳng tới file thật (vd. `from '#src/modules/resource/dto/create-resource.dto.js'`, không phải `from '#src/modules/resource/dto/index.js'`).

**Lý do**: project dùng ESM (`"type": "module"`) + NestJS DI dựa trên **class reference làm token**. Barrel file (đặc biệt với vòng phụ thuộc giữa các module) là nguồn gây lỗi kinh điển trong ESM — module load theo thứ tự khác dự kiến, hoặc 1 class bị load 2 lần qua 2 đường (trực tiếp và qua barrel) tạo ra 2 object class khác nhau về mặt tham chiếu, khiến NestJS DI báo "cannot resolve dependency" dù code nhìn thì đúng 100% (xem thêm [§4](#4-import-alias-src--dùng-ở-mọi-nơi) — đây là **chính xác loại bug** đã gặp phải khi thử nghiệm alias, chỉ khác là do 2 specifier khác nhau resolve ra thay vì qua barrel).

## 4. Import alias `#src/*` — dùng ở mọi nơi

Mọi import trỏ vào `src/` dùng alias `#src/*`, kể cả trong cùng thư mục và trong file test. Không dùng relative import (`./`, `../`) tới file trong `src/`. Ngoại lệ: `src/generated/` (Prisma sinh tự động) và import tới `test/support/` từ file e2e.

```ts
// ✓ Đúng — ở bất kỳ đâu (src/, *.spec.ts, test/)
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';

// ✗ Sai
import { PrismaService } from '#src/infrastructure/database/prisma.service.js';
```

Alias là [Node subpath imports](https://nodejs.org/api/packages.html#subpath-imports), khai ở `package.json`:

```json
"imports": {
  "#src/*": { "types": ["./src/*", null], "default": "./dist/*" }
}
```

| Môi trường        | `#src/x.js` resolve tới                                                            |
| ----------------- | ---------------------------------------------------------------------------------- |
| `tsc` / typecheck | `src/x.ts` (điều kiện `types`); không có file trong `src/` → lỗi `TS2307`          |
| `node dist/main`  | `dist/x.js` (điều kiện `default`)                                                  |
| Vitest            | `src/x.ts` — qua `resolve.alias` trong `vitest.config.ts` / `vitest.config.e2e.ts` |

### Vì sao `#src` mà không phải `@src`

- **`@src/*` (tsconfig `paths`) không chạy được ở runtime.** `tsc` không viết lại `paths` khi build, và Node coi mọi specifier bắt đầu bằng `@` là tên npm package có scope → `Cannot find package '@src/...'`. Muốn dùng phải thêm bước viết lại đường dẫn sau build (`tsc-alias`) hoặc custom loader.
- **`#` là ký tự Node dành riêng cho subpath imports** — Node, `tsc` (`nodenext`) và Vitest đều hiểu sẵn, không cần thêm công cụ.

### Hai lỗi đã gặp — vẫn phải tránh

1. **Một class import bằng 2 kiểu specifier → NestJS DI coi là 2 class khác nhau.** Vite/Vitest coi `#src/a.js` và `../a.js` là 2 module riêng (dù cùng 1 file) → 2 object class khác tham chiếu → "Nest can't resolve dependencies". Typecheck, lint và unit test có mock **không bắt được**, chỉ lộ ra khi chạy DI thật (e2e, app boot). → Đây là lý do quy tắc là "`#src` ở mọi nơi", không có vùng nào được trộn với relative.
2. **Vitest không được resolve `#src` sang `dist/`.** Nếu bỏ `resolve.alias` trong config Vitest, Vite đi theo điều kiện `default` → test chạy trên bản build cũ trong `dist/` (hoặc lỗi `Cannot find module` khi chưa build). Đừng thêm điều kiện resolve toàn cục (`ssr.resolve.conditions`) thay cho alias — nó đổi cách resolve của cả dependency (đã làm vỡ `@opentelemetry/api`).
3. **Typecheck không được rơi về `.d.ts` cũ trong `dist/`.** Khi file đích của điều kiện `types` không tồn tại, TypeScript thử tiếp điều kiện kế tiếp (`default`) và nhận `dist/**/*.d.ts` còn sót từ lần build trước → import tới file đã xoá hoặc đổi tên vẫn typecheck đạt ở máy, chỉ CI (không có `dist/`) mới báo. Phần tử `null` cuối mảng `types` chặn việc đó: TypeScript dừng ở `null` thay vì đi tiếp. Node không đọc điều kiện `types` nên runtime (`node dist/...`) không đổi. Đừng bỏ `null` khi sửa khối `imports`.

Ngoài ra: **không chạy dev/build code NestJS bằng `tsx`/esbuild** — esbuild không emit đủ `design:paramtypes` (`emitDecoratorMetadata`) cho một số class (vd. `PrismaService extends PrismaClient`) → tham số constructor `undefined` lúc runtime. Dùng `nest start --watch` (dùng `tsc`).

## 5. `any` — hạn chế, có lint rule bắt

`oxlint.json` bật `@typescript-eslint/no-explicit-any: warn`. Toàn bộ `src/` hiện tại (kể cả test) **không có chỗ nào dùng `any`** — giữ nguyên như vậy. Khi thật sự cần kiểu động (hiếm, vd. tương tác với thư viện thiếu type), ưu tiên `unknown` + type guard hoặc generic thay vì `any`; nếu bắt buộc phải dùng `any`, để nguyên cảnh báo lint (không `// eslint-disable`) trừ khi có lý do rõ ràng ghi lại tại chỗ.

## 6. Thứ tự import

Package ngoài (`@nestjs/*`, thư viện npm khác) đứng trước import nội bộ dùng alias `#src/*`, theo quy tắc ở §4. Không dùng relative import vào `src/`.

## 7. Khi nào tách file

Giới hạn dòng mỗi file và các trường hợp miễn: [module-architecture-conventions.md §8](module-architecture-conventions.md#8-giới-hạn-kích-thước-file).

## 8. Luật lint về độ dễ đọc

oxlint bật ba luật ở mức error, áp cho cả `src/` và `test/` (sinh từ `scripts/generate-oxlint-boundaries.ts`):

- `no-nested-ternary`: không lồng ternary. Thay bằng `if`/`return` sớm, `switch` hoặc bảng tra (`Map`).
- `complexity` tối đa 20 và `max-depth` tối đa 4 mỗi hàm: quá ngưỡng thì tách hàm.

Đây là hàng rào chi phí thấp, không nhằm bắt bug. Không thêm luật kiểu gu viết code chỉ vì một công cụ khác (ví dụ SonarQube for IDE) cảnh báo. SonarQube for IDE chỉ là gợi ý cá nhân: khi nó trái với tài liệu này, tài liệu thắng.

## Checklist khi thêm file mới

- [ ] Tên file kebab-case, đúng hậu tố theo vai trò ([§1](#1-đặt-tên-file))
- [ ] File nằm trong module/thực thể và đúng thư mục vai trò; chỉ tạo thư mục có file thực tế ([module-architecture §2](module-architecture-conventions.md#2-bộ-khung-thư-mục))
- [ ] Không import file ruột của module khác; chỉ import `<module>.module.ts` và class công khai `<module>.service.ts` ([module-architecture §7](module-architecture-conventions.md#7-ranh-giới-module-và-feature))
- [ ] Không tạo `index.ts` barrel file
- [ ] Import tới file trong `src/` dùng `#src/...` — không dùng relative, kể cả trong cùng thư mục và trong test
- [ ] Không thêm `any` mới trừ khi thực sự cần thiết (lint sẽ warn)
