# 04 - Khả năng của oxlint cho boundary rules (`no-restricted-imports`)

Câu hỏi: oxlint có dùng được `no-restricted-imports` (`patterns` + `overrides` theo file glob) để diễn đạt 3 boundary rule không, và `overrides` merge với config top-level như thế nào.

## Phiên bản đã test

- `oxlint` **1.81.0** (`node_modules/oxlint/package.json` của checkout chính; `package.json` khai báo `^1.58.0`). Worktree không có `node_modules` nên chạy binary của checkout chính.
- Base config thật là `origin/dev:oxlint.json`: top-level `no-restricted-imports` với `paths` cho `permissions.guard.js` / `permissions.decorator.js`, và một override `src/security/authorization/**` tắt rule.
- Probe: `docs/plan/wayfinding/src-wide-architecture-standard/research/oxlint-probe/` (fixtures dưới `src/`, config `oxlint.*.json`, chạy bằng `OXLINT=<path tới oxlint> bash run.sh oxlint.X.json`). Không sửa `oxlint.json` hay `src/` của repo.

Lưu ý quan sát được ở 1.81.0: mỗi diagnostic của rule này in ra **hai lần** (cả với config top-level đơn giản, file chỉ có một import). Đây là quirk output, không ảnh hưởng kết quả pass/fail; kết quả bên dưới đã `uniq`.

## Kết luận theo rule

| Rule                                                                        | Kết quả                             | Ghi chú ngắn                                                      |
| --------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------- |
| 1. `domain/**` cấm `@nestjs/*`, `#src/infrastructure/*`, `#src/generated/*` | **Hỗ trợ** (cần `**` thay `*`)      | `*` kiểu gitignore không vượt qua `/`                             |
| 2. `*.controller.ts` cấm `prisma.service.js`                                | **Hỗ trợ**                          | dùng `paths` hoặc `patterns` trong override                       |
| 3. Module A không import internals module B                                 | **Một phần**                        | chạy được nhưng phải liệt kê từng module, không có cách "generic" |
| Merge override với top-level                                                | **Thay thế (replace), không merge** | override sau thắng hoàn toàn cho cùng rule                        |

### Rule 1 - supported

```json
{
  "files": ["src/**/domain/**"],
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["@nestjs/**", "#src/infrastructure/**", "#src/generated/**"],
            "message": "domain không được import framework/infra"
          }
        ]
      }
    ]
  }
}
```

Đã verify (`oxlint.B1-domain.json`): `@nestjs/common`, `#src/infrastructure/database/prisma.service.js`, `#src/generated/prisma/client.js` đều bị bắt; `node:fs` và import cùng module không bị bắt.

Giới hạn quan trọng (verify bằng `oxlint.D-merge.json`, dùng đúng `*` như đề bài): với `@nestjs/*`, `#src/infrastructure/*`, `#src/generated/*` thì chỉ import **con trực tiếp** (`#src/infrastructure/x.js`) bị bắt; `#src/infrastructure/database/prisma.service.js`, `#src/generated/prisma/client.js` và `@nestjs/common/internal.js` **lọt**. Phải dùng `**`.

### Rule 2 - supported

```json
{
  "files": ["**/*.controller.ts"],
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "paths": [
          {
            "name": "#src/infrastructure/database/prisma.service.js",
            "message": "controller không import PrismaService"
          }
        ]
      }
    ]
  }
}
```

Verify (`oxlint.B2-controller.json`): `orders.controller.ts` bị bắt; `orders.service.ts` import cùng file thì không. Import khác trong `infrastructure/database/other.js` không bị bắt (`paths` so khớp chính xác specifier).

### Rule 3 - partially

Mỗi module một override, dùng negation kiểu gitignore trong `group`:

```json
{
  "files": ["src/modules/orders/**"],
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["#src/modules/*/**", "!#src/modules/orders/**"],
            "message": "không import internals của module khác"
          }
        ]
      }
    ]
  }
}
```

Verify (`oxlint.B3-modules.json`): import `#src/modules/users/...` từ `orders/**` bị bắt, import `#src/modules/orders/internal/a.js` từ chính `orders` không bị bắt; chiều ngược lại (`users` -> `orders`) cũng đúng. Negation `!` hoạt động dù trang docs rule không nhắc tới.

Cho phép barrel (`index.js`) làm public API: thêm `"!#src/modules/*/index.js"` vào `group` (`oxlint.F-barrel.json`): `#src/modules/users/index.js` được phép, `#src/modules/users/users.service.js` vẫn bị cấm.

**Có cách "generic" không? Không.** Bằng chứng:

1. `group` là gitignore glob tĩnh; không có backreference tới tên module của file đang lint.
2. `regex` chạy bằng Rust regex, **không hỗ trợ lookahead/lookbehind**. Docs xác nhận (https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports). Thử `^#src/modules/(?!orders/)` (`oxlint.E-regex.json`, `oxlint.G-regex-plain.json`): **không báo lỗi gì, cũng không bắt gì** - pattern bị im lặng bỏ qua, nguy hiểm vì CI vẫn xanh. Regex thường (`^#src/modules/users/`, `^#src/modules/(?:users|cart)/`) chạy đúng.
3. Vì vậy với N module cần N override (mỗi override liệt kê "mọi thứ trừ chính nó" bằng `!`). Một cách khác là liệt kê regex các module bị cấm theo từng module, vẫn thủ công. Hiện có 6 module (`cart catalog checkout identity inventory voucher` + nếu thêm module mới phải thêm override).

## Override merge với top-level: REPLACE, không merge

Docs (https://oxc.rs/docs/guide/usage/linter/config.html) không nói rõ; test thực tế:

- `oxlint.D-merge.json`: top-level có `paths` (permissions guard), override `domain/**` chỉ có `patterns`. Trong file domain, import `permissions.guard.js` **không bị báo** -> option `paths` top-level bị thay thế hoàn toàn, không merge theo key `paths`/`patterns`. Ngoài domain (`infrastructure/database/other.ts`, `users/users.service.ts`) thì `paths` top-level vẫn báo.
- `oxlint.A.json` / `oxlint.H-combined.json`: file khớp **nhiều** override (vd. `orders/domain/*.ts` khớp `src/**/domain/**` và `src/modules/orders/**`) -> chỉ override **khai báo sau** có hiệu lực; rule 1 mất tác dụng ở `orders/domain`. Tương tự `orders.controller.ts` mất rule 2 khi nằm sau override `orders/**`.
- Hệ quả thiết kế: (a) mỗi override phải lặp lại `paths` của permissions nếu muốn giữ; (b) với file chồng nhiều tập luật, cần override "giao" khai báo cuối cùng chứa đủ `paths` + `patterns` (xem `oxlint.H-combined.json`: override `orders/**/*.controller.ts` gộp guard + prisma + cross-module và hoạt động đúng); (c) số override tăng theo tổ hợp (module x layer).
- Override có `"no-restricted-imports": "off"` (như `src/security/authorization/**` hiện tại) tắt toàn bộ rule cho file đó, kể cả boundary rule mới.

## Giới hạn tổng hợp

- `*` không vượt `/`; phải dùng `**`.
- Không có tên module động; cross-module rule phải liệt kê từng module.
- Regex không có lookaround và thất bại im lặng.
- Không merge giữa top-level và override, cũng không merge giữa các override chồng nhau.
- Chỉ kiểm tra chuỗi specifier. Không resolve alias: import tương đối (`../users/x.js`) vượt module sẽ **lọt** (không verify riêng; suy ra từ việc rule chỉ so khớp text specifier, nhưng repo đã dùng alias `#src/...`). Không biết "module của file hiện tại" ngoài glob `files`.
- Không bắt `import()` type/`require` ngoài phạm vi rule nếu docs không nói; chưa test.

## Phương án thay thế (nếu cần generic hoặc muốn ít config)

- Rẻ nhất, giữ trong oxlint: generate phần `overrides` rule 3 từ danh sách thư mục `src/modules/*` bằng script nhỏ (hoặc chấp nhận sửa tay khi thêm module). Rule 1, 2 viết tay được.
- Generic thật sự: `dependency-cruiser` (`forbidden` rule với `from.path: "^src/modules/([^/]+)/"` và `to.pathNot: "^src/modules/$1/"` - có capture group `$1`) hoặc `eslint-plugin-boundaries`/`import/no-restricted-paths`. dependency-cruiser cũng resolve alias và relative import. Chưa cài/chạy thử trong probe này; thông tin dựa trên docs của công cụ (https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md), nên cần verify nếu chọn.
- Rẻ nhưng thô: script `grep` trong CI cho từng rule (không cần dependency, không hiểu glob/negation).

## Nguồn

- https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports (options `paths`, `patterns`, `group`, `regex`, `importNames`, ghi chú Rust regex)
- https://oxc.rs/docs/guide/usage/linter/config.html (`overrides`)
- `node_modules/oxlint/configuration_schema.json` (definitions `NoRestrictedImportsConfig`, `RestrictedPattern`, `OxlintOverride`) - checkout chính, oxlint 1.81.0
- Probe thực nghiệm: `research/oxlint-probe/` (A, B1-B3, C, D, E, F, G, H)
