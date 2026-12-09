---
status: done
pr: #143
blocked-by:
  - 39-shared-architecture-foundations
---

# Script sinh luật lint ranh giới

## Yêu cầu

**Blocked by:** 39-shared-architecture-foundations

**What to build:** Script sinh cấu hình oxlint chặn import sai ranh giới, bước kiểm tra trong CI, luật `max-lines` và cấm import tương đối. Lúc này **chưa có module nào trong danh sách đã chuyển đổi**, nên luật tầng/ranh giới chưa áp cho module nào.

**Quyết định nguồn:** [Bộ luật lint bắt buộc và lộ trình bật](../../../archive/README.md), [Khả năng của oxlint để chặn import sai ranh giới](../../../archive/README.md) (đọc cả file docs/research trên branch `docs/research-oxlint-boundary-capability` nếu cần config mẫu).

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Việc cần làm

1. `scripts/generate-oxlint-boundaries.ts` (chạy bằng `tsx`), thêm npm script `lint:boundaries` (ghi `oxlint.json`) và `lint:boundaries:check` (so sánh, exit 1 nếu khác).
2. Đầu vào trong script: danh sách module đã chuyển đổi (khởi đầu rỗng), danh sách feature của module nhiều feature (`catalog`: category, product, product-option, pricing; `identity`: auth, access, internal-account), danh sách tạm `max-lines` (13 file trong ticket [Chia việc triển khai thành task](../../../archive/README.md)).
3. Script sinh override cho từng nhóm file, **mỗi override mang đủ bộ luật áp cho nhóm đó** (override thay thế, không gộp; override khớp sau cùng thắng). Luôn giữ luật permissions top-level hiện có; xử lý override `off` của `src/security/authorization/**` để không tắt luật mới ngoài ý muốn.
4. 7 luật (chỉ áp luật 1–6 cho module trong danh sách đã chuyển đổi):
   1. `**/domain/**` cấm `@nestjs/**`, `#src/infrastructure/**`, `#src/generated/**` (dùng `**`, không dùng `*`).
   2. `**/application/**` cấm `#src/generated/**`, `#src/infrastructure/database/prisma.service.js`, `nestjs-cls`, `@nestjs-cls/**`, adapter trong `infrastructure/`; cho phép `#src/infrastructure/**/*.port.js`.
   3. `**/domain/**`, `**/application/**` cấm `importNames` các HTTP exception của `@nestjs/common` (`NotFoundException`, `ConflictException`, `BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `UnprocessableEntityException`, `HttpException`). Nếu oxlint không hỗ trợ `importNames` kèm pattern như mong muốn thì ghi rõ trong `report.md` và dùng cách thay thế rẻ nhất (grep trong CI).
   4. `**/admin/**`, `**/storefront/**`, `**/presentation/**` cấm `PrismaService`, `#src/generated/**`.
   5. `src/modules/<a>/**` cấm `#src/modules/*/**` trừ chính `<a>`, `#src/modules/<b>/<b>.module.js` và `#src/modules/<b>/application/<b>.service.js` của từng module khác (liệt kê tường minh theo tên module, không dùng regex lookahead).
   6. Feature X trong cùng module cấm import feature Y trừ `domain/`, `presentation/` và đúng file `application/<y>.service.js`.
   7. `max-lines` 200, `skipBlankLines`, `skipComments`; bỏ qua `src/generated/**`, `**/*.spec.ts`, `**/*.e2e-spec.ts` và file trong danh sách tạm. Cấm import tương đối (`./**`, `../**`) trong `src/**` trừ `src/generated/**`.
5. Thêm `npm run lint:boundaries:check` vào job lint của `.github/workflows/ci.yml`.
6. Viết probe nhỏ (fixture trong thư mục test của script, không trong `src/`) chứng minh mỗi luật bắt đúng một vi phạm và không bắt import hợp lệ.

### Tiêu chí nghiệm thu

- [ ] `npm run lint` đạt trên code hiện tại (vì chưa module nào trong danh sách).
- [ ] `npm run lint:boundaries:check` đạt; sửa tay `oxlint.json` làm nó fail.
- [ ] Probe chứng minh 7 luật hoạt động, gồm cả trường hợp file khớp nhiều nhóm.
- [ ] Đưa một module vào danh sách thử nghiệm cục bộ (không commit) cho thấy luật bắt được vi phạm thật, ghi kết quả vào `report.md`.
- [ ] Cập nhật `.claude/rules/module-architecture.md` mục Lint (script đã tồn tại); `npm run agents:check` đạt.

## Kết quả

### Report: Script sinh luật lint ranh giới (`report.md`)

#### Đã làm

- `scripts/generate-oxlint-boundaries.ts` (chạy bằng `tsx`) sinh `oxlint.json`; `npm run lint:boundaries` ghi, `npm run lint:boundaries:check` so sánh và exit 1 nếu khác. Đầu ra được format bằng prettier theo cấu hình repo để `format:check` không xung đột.
- Đầu vào trong script: `MIGRATED_MODULES` (rỗng), `MODULE_FEATURES` (`catalog`, `identity`), `MAX_LINES_TEMPORARY_EXEMPT`. Danh sách module lấy từ `src/modules/*`.
- CI: bước `npm run lint:boundaries:check` trong job `lint`.
- Probe: `scripts/oxlint-boundaries/boundaries.spec.ts` (39 test, chạy bằng `vitest`). Fixture được ghi vào thư mục tạm khi chạy, không nằm trong `src/`; mỗi luật 1-7 có một ca vi phạm bị bắt và một import hợp lệ không bị bắt, kèm các ca file khớp nhiều nhóm.
- Cập nhật mục Lint của `.claude/rules/module-architecture.md` và ghi chú "Trạng thái triển khai" + khung §9 của `docs/canonical/conventions/module-architecture-conventions.md`.

#### Phát hiện về oxlint (quan trọng cho các task chuyển module)

1. `importNames` hoạt động trong `paths` (`{ name: '@nestjs/common', importNames: [...] }`), nên luật 3 không cần grep CI.
2. Mọi `patterns` của cùng một rule dùng chung MỘT bộ khớp gitignore: dấu `!` ở pattern này re-include kết quả của pattern khác. Probe cho thấy `!#src/modules/<self>/**` (cách ticket 04 đề xuất cho luật 5) làm luật 2 và 6 im lặng không bắt gì. Do đó luật 5 được sinh thành một pattern cho từng module khác, chỉ phủ định đúng hai file công khai của module đó (`<b>.module.js`, `application/<b>.service.js`), không phủ định chính module. Đây là chỗ lệch nhỏ so với ticket (kết quả hành vi giống hệt; ticket nói "liệt kê tường minh theo tên module").
3. oxlint in mỗi lỗi `no-restricted-imports` hai lần (đã biết từ ticket 04); probe loại trùng.
4. Override `excludeFiles` được hỗ trợ, nên luật tương đối + max-lines áp cho `src/**` trừ `src/generated/**` mà không cần override khôi phục.
5. Override `off` của `src/security/authorization/**` được thay bằng override chỉ giữ cấm import tương đối (bỏ permissions, vì thư mục này định nghĩa guard), để luật 7 không bị tắt.

#### Danh sách tạm `max-lines`

Đếm lại bằng luật thật (`skipBlankLines`, `skipComments`), chỉ **7** trong 13 file ở ticket 09 vượt 200: `checkout.service.ts` (496), `access.service.ts` (299), `session.service.ts` (236), `prisma-category.repository.ts` (233), `prisma-category-translation.persistence.ts` (235), `admin-product.service.ts` (204), `cart.service.ts` (216). 6 file còn lại (`admin-voucher.service.ts`, `admin-product.controller.ts`, `auth.controller.ts`, `admin-category.service.ts`, `internal-account.service.ts`, `registration.service.ts`) đã dưới 200 khi bỏ dòng trống/comment nên không đưa vào danh sách. Không có file ngoài danh sách ticket vượt ngưỡng (task 39 không thêm file vượt).

#### Thử nghiệm cục bộ (không commit)

Đặt `MIGRATED_MODULES = ['voucher', 'catalog']`, sinh lại và chạy oxlint trên `src/`: 18 dòng vi phạm thật (luật 1: 7, 2: 3, 3: 2, 4: 4, 6: 2; luật 5 không có vì không file nào import nội bộ module khác), ví dụ:

- Luật 1: `catalog/pricing/domain/active-sale-prices.ts:1` import `PrismaService`; `catalog/product/domain/product-search.query.ts:1` và `voucher/domain/voucher-status.ts:1` import `#src/generated/...`.
- Luật 3: `catalog/pricing/domain/sale-price-guards.ts:1` (`ConflictException`), `catalog/category/application/shared/localization/category-language.service.ts:1` (`BadRequestException`).
- Luật 2: `category-language-race.spec.ts:2-3` (PrismaService và adapter trong `application/`).
- Luật 4: `catalog/category/admin/dto/category/category-translation-response.dto.ts:2` và 3 file spec trong `admin/application/` import `#src/generated/...`.
- Luật 6: `catalog/product/dto/shared/variant-response.dto.ts:3` (import `product-option/dto/...`), `catalog/category/admin/controllers/admin-category-image.controller.ts:17` (import `product/dto/...`).

Sau thử nghiệm đã khôi phục script và `oxlint.json` (`lint:boundaries:check` đạt).

#### Lưu ý / câu hỏi mở

- Cây thư mục hiện tại của Category có `admin/application/`. Glob `.../admin/**` đặt sau `.../application/**` nên thư mục đó nhận luật 4 chứ không phải luật 2/3. Task 43 sẽ đưa về bố cục chuẩn nên không xử lý ở đây.
- Spec test (`*.spec.ts`) vẫn chịu luật import 1-6 (chỉ miễn `max-lines`), nên các spec hiện có trong `application/` sẽ bị bắt khi module chuyển đổi (xem luật 2/4 ở trên); task chuyển module phải sửa tối thiểu hoặc đặt đúng chỗ.
- `max-lines` chỉ áp cho `src/**`, không áp cho `test/`.

#### Sửa theo code review

- **Luật 2 làm lọt luật 5/6 (đổi cấu hình sinh ra)**: các phủ định `!…*.port.js` của luật 2 nằm chung bộ khớp gitignore với pattern luật 5/6, nên file `.port.js` dưới `infrastructure/` của module/feature KHÁC bị re-include và không bị báo. Trước: luật 2 dùng `#src/modules/**/infrastructure/**` kèm `!#src/modules/**/infrastructure/**/*.port.js`. Nay: nhóm pattern infra của luật 2 chỉ gồm `#src/infrastructure/**` (+ `!…/*.port.js`) và `infrastructure/**` của CHÍNH scope (module hoặc feature) đang xét (+ phủ định port của riêng nó). `APPLICATION_RULES` thành hàm `applicationRules(dir)`. Module/feature khác do luật 5/6 chặn, kể cả port của chúng. Probe mới: `alpha/application` import `beta/infrastructure/beta.port.js` ra L5; `shop/cat/application` import `shop/prod/infrastructure/x.port.js` ra L6.
- **Luật 3**: `HTTP_EXCEPTIONS` phủ mọi lớp con `HttpException` export bởi `@nestjs/common/exceptions` đã cài (22 tên gồm `HttpException`; bỏ `IntrinsicException` vì không phải HttpException). Probe cho `GoneException`, `ServiceUnavailableException`, `MisdirectedException`.
- **Guard `MAX_LINES_TEMPORARY_EXEMPT`**: tách thành hàm export `checkMaxLinesExemptions(exempt, root)`, báo file không tồn tại và file có số dòng đếm được (bỏ dòng trống và comment như luật) <= 200, kèm lời nhắc "drop it from MAX_LINES_TEMPORARY_EXEMPT". Chạy ở mọi chế độ (ghi và `--check`) trước khi sinh/so sánh, nên không bypass được. Probe kiểm tra qua thư mục tạm.
