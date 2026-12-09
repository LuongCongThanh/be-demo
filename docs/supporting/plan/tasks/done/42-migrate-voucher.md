---
status: done
pr: #146
blocked-by:
  - 40-lint-boundary-generator
---

# Chuyển module voucher sang kiến trúc chung

## Yêu cầu

**Blocked by:** 40-lint-boundary-generator

**What to build:** Chuyển module voucher sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

**Quyết định nguồn:** [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md), [Ownership dữ liệu cho cart và checkout](../../../archive/README.md)

**Hình đích minh họa:** [cây toàn `src/modules`](../../../archive/README.md). Đây là minh họa; tên file chính xác chốt theo code lúc làm.

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Ràng buộc chung (refactor thuần, không đổi hành vi)

- **Không đổi** route, HTTP method, status code, response shape, message lỗi, Swagger. Không đổi schema Prisma hay migration.
- Không trộn sửa bug hay tính năng mới vào PR này. Thấy bug thì ghi vào `report.md`, không sửa.
- Mỗi file ≤ 200 dòng (không tính dòng trống, comment), mục tiêu ~150. Vượt thì tách theo trách nhiệm.
- Không tạo thư mục rỗng; không tạo interface/port/mapper khi không có nhu cầu thật.
- Không dùng barrel `index.ts`; import bằng alias `#src/...js`, không import tương đối.
- Test: E2E giữ nguyên và phải xanh. Unit test hỏng vì service không còn dùng `PrismaService` thì **sửa tối thiểu**: thay mock Prisma bằng repository giả (object cài đặt abstract class port). Không viết test mới (test phase làm sau), không xoá/skip test.

### Việc cần làm

1. Cấu trúc: `voucher/domain/` (`voucher-status.ts` giữ, thêm `voucher.model.ts`), `voucher/application/ports/voucher.repository.ts` (bảng `vouchers`, `voucher_usages`), `voucher/infrastructure/prisma-voucher.repository.ts`, `voucher/admin/controllers/`, `voucher/admin/dto/`.
2. Service Back-office: `voucher/application/admin-voucher.service.ts`, không export. File hiện 219 dòng: tách theo trách nhiệm để ≤ 200 (ví dụ tách phần kiểm tra/chuẩn hoá đầu vào thành hàm thuần ở `domain/`).
3. **Class công khai** `voucher/application/voucher.service.ts` (`VoucherService`), provider duy nhất `VoucherModule` export cho nghiệp vụ:
   - `evaluate(code, buyer: { userId?: string; phone: string }, subtotal, options?: { lockForUpdate?: boolean })` → snapshot voucher (các field `VoucherSnapshot` checkout đang dùng: id, code, type, value, maxDiscount, minSubtotal, totalLimit, perBuyerLimit, usedCount). Điều kiện y hệt `findVoucher` trong `checkout.service.ts` (đang hoạt động, đúng hạn, đủ `minSubtotal`, chưa vượt `totalLimit`, chưa vượt `perBuyerLimit` theo phone hoặc userId). Không đạt thì ném `InvalidInputError` với **đúng message hiện tại**; checkout tự đổi loại lỗi theo bước (task 46). `lockForUpdate` khoá dòng voucher theo `code` (như `lockVoucher`).
   - `recordUsage(voucherId, orderId, buyer, discount)` → tăng `usedCount` và tạo `voucher_usages` (y hệt checkout).
   - Chưa đổi checkout gọi các hàm này.
4. Đổi exception trong domain/application sang lỗi chung, giữ message.
5. Cập nhật tài liệu module voucher nếu có (`docs/canonical/architecture/02-modules.md` §4).

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/voucher/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`voucher`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 42, chuyển module voucher sang kiến trúc chung (`report.md`)

#### Số file trước và sau

- Trước: 9 file trong `src/modules/voucher/` (`voucher.module.ts`, `controllers/admin/admin-voucher.controller.ts`, `services/admin/admin-voucher.service.ts` 219 dòng thô, `domain/voucher-status.ts`, 5 file `dto/admin/*.dto.ts`).
- Sau: 15 file: `voucher.module.ts`, `domain/{voucher.model.ts, voucher-status.ts, voucher-rules.ts}`, `application/{admin-voucher.service.ts, voucher.service.ts, ports/voucher.repository.ts}`, `infrastructure/{prisma-voucher.repository.ts, voucher-status-where.ts}`, `admin/controllers/admin-voucher.controller.ts`, `admin/dto/*.dto.ts` (5 file). File lớn nhất (`prisma-voucher.repository.ts`) 138 dòng tính; `AdminVoucherService` 110 dòng tính. Không file voucher nào có trong `MAX_LINES_TEMPORARY_EXEMPT`.

#### Khác biệt và diễn giải so với spec

1. `VoucherService.evaluate(code, buyer, subtotal, options?: { lockForUpdate?, now? })` trả đủ `VoucherSnapshot` của checkout (thêm `startsAt`, `endsAt`, `isActive` ngoài danh sách trong spec). `now` mặc định `new Date()`. Hai message giữ đúng: `Voucher "<code>" is unavailable or does not meet its conditions` và `Voucher "<code>" has reached this buyer's usage limit`, đều ném `InvalidInputError`. Số tiền vượt phạm vi an toàn ném `InvalidInputError('Checkout amounts exceed the supported numeric range')` (checkout dùng `BadRequestException` cùng message, cùng 400).
2. `lockForUpdate` chạy `SELECT id FROM vouchers WHERE code = ... FOR UPDATE` ở adapter, rồi mới đọc; ngoài giao dịch ném `Error` thường (như inventory).
3. `recordUsage(voucherId, orderId, buyer, discount)`: `incrementUsedCount` rồi `addUsage` (`userId` và `phone` lấy từ `buyer`), giống checkout. Checkout không bị sửa.
4. Domain Model dùng `number` cho tiền (adapter đổi từ `BigInt`). Việc kiểm `isSafeInteger` cho kết quả như cũ vì mọi `bigint` ngoài vùng an toàn đổi sang `number` không an toàn. Model không có `createdById` nên response admin không lộ thêm trường.
5. `VoucherType` (const + type) khai báo trong `domain/voucher.model.ts` thay cho enum Prisma sinh ra, để `admin/dto` không import `#src/generated`. Giá trị và thứ tự `PERCENT`, `FIXED` giống nhau; `openapi.json` không đổi.
6. `voucherStatus` giữ trong `domain/`; `voucherStatusWhere` (trả kiểu Prisma) chuyển sang `infrastructure/voucher-status-where.ts`.
7. Hàm thuần tách khỏi service sang `domain/voucher-rules.ts`: `assertTerms`, `changedFields`, `EDITABLE_AFTER_USE`, `NOT_NULL`, `isApplicable`, `toSnapshot`, `safeAmount`.
8. `AdminVoucherService` nhận kiểu inline/domain (`VoucherListQuery`, `VoucherChanges`, input tạo) thay vì DTO, và trả `VoucherWithStatus` (model kèm `status`) thay cho `toResponse`; không còn mapper vì hình dạng giống `VoucherResponseDto`. Thứ tự khoá trong JSON có `status` ở cuối (không đổi tên/giá trị trường).
9. Lỗi: `NotFoundException` -> `NotFoundError`, `ConflictException` -> `ConflictError`, `BadRequestException` -> `InvalidInputError`, giữ nguyên message. Trùng mã: adapter bắt `P2002` và trả `null`, service ném `ConflictError('Voucher code "<code>" already exists')`.
10. `update`/`remove` mở giao dịch bằng `TransactionRunner.run()` thay cho `prisma.$transaction`; khoá dòng theo `id` nằm trong `PrismaVoucherRepository.lockById`.
11. `VoucherModule` vẫn import `PassportModule.register({})` (không đổi hành vi); export `VoucherService`.
12. Không có unit spec voucher, nên không sửa/thêm test nào.

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (chỉ còn cảnh báo cũ ở `cart.service.ts`, `email-throttler.guard.ts`), `npm run lint:boundaries` + `lint:boundaries:check`, `npm run agents:check`, prettier trên file đã sửa: đạt.
- `npm test`: 51 file, 408 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/voucher | grep -v /infrastructure/` rỗng; `domain/` và `application/` chỉ import `Injectable` từ `@nestjs/common`, không import HTTP exception; grep đường dẫn cũ (`voucher/controllers`, `voucher/services`, `voucher/dto`) trong `docs/` (ngoài `docs/supporting/plan/`) và `src/` rỗng.
- `npm run test:e2e` không chạy được cục bộ (DB cục bộ thiếu migration); CI chạy đủ. Chưa có test cho `VoucherService` và `PrismaVoucherRepository` (giai đoạn test được hoãn).

#### Bug phát hiện, không sửa

- Checkout tự có `findVoucher`/`lockVoucher`/ghi lượt dùng riêng, trùng với `VoucherService`; task 46 sẽ chuyển sang gọi service, hiện chưa đổi.
- `evaluate` đọc `usedCount` và đếm lượt dùng không kèm khoá nếu gọi không có `lockForUpdate`; caller phải khoá khi đặt đơn (giống checkout hiện tại).

#### Sửa theo code review

##### Đã sửa

- `isApplicable` (`domain/voucher-rules.ts`) trả `boolean` thường, nhận `Voucher` không null; `VoucherService.evaluate` tự xử lý trường hợp không tìm thấy (`!voucher`) trước khi gọi.
- `incrementUsedCount` chạy `UPDATE ... WHERE id = ... AND (total_limit IS NULL OR used_count < total_limit)` qua `$executeRaw` (`txHost.tx`) và trả `boolean` (có dòng được tăng hay không). `VoucherService.recordUsage` ném `ConflictError('Voucher "<code>" is unavailable or does not meet its conditions')` khi trả `false` và không tạo dòng `voucher_usages`. JSDoc nhắc caller vẫn `evaluate(..., { lockForUpdate: true })` trong cùng `TransactionRunner.run()`. Chữ ký `recordUsage` giữ nguyên; mã Voucher lấy bằng `findById` chỉ khi lỗi.

##### Ghi nhận, không sửa

- `safeAmount` giữ nguyên thông điệp của checkout vì `evaluate` phải khớp thông điệp checkout; task 46 có thể xem lại.
- Chưa có test cho `VoucherService` và `PrismaVoucherRepository` (giai đoạn test được hoãn); cần có trước khi task 46 chuyển checkout sang dùng service này.
