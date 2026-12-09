---
status: done
pr: #144
blocked-by:
  - 40-lint-boundary-generator
---

# Chuyển module inventory sang kiến trúc chung

## Yêu cầu

**Blocked by:** 40-lint-boundary-generator

**What to build:** Chuyển module inventory sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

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

1. Cấu trúc: `inventory/domain/inventory.model.ts` (type thuần), `inventory/application/ports/inventory.repository.ts` (abstract class, mọi đọc/ghi `inventory`, `inventory_movements`, `inventory_stock_counts`, `awaiting_dispatch_items`), `inventory/infrastructure/prisma-inventory.repository.ts` (dùng `txHost.tx`), `inventory/admin/controllers/inventory.controller.ts`, `inventory/admin/dto/`.
2. Service Back-office hiện tại đổi thành `inventory/application/admin-inventory.service.ts`, **không export**. Mọi `this.prisma.*`/`$transaction` chuyển vào adapter hoặc `TransactionRunner.run()`.
3. **Class công khai** `inventory/application/inventory.service.ts` (`InventoryService`), là provider duy nhất `InventoryModule` export, chỉ gồm:
   - `getAvailability(variantIds, options?: { lockForUpdate?: boolean })` → mỗi variant: số lượng, số đang giữ, số còn bán được. `lockForUpdate` khoá dòng `inventory` theo thứ tự `variant_id` tăng dần (giống `lockRows` hiện ở checkout), chỉ có tác dụng trong `TransactionRunner.run()`.
   - `commitStockForOrder(orderId, lines)` → trừ tồn có điều kiện đủ hàng (giữ đúng câu `updateMany ... quantity: { gte: quantity + reserved }` của checkout) và tạo `awaiting_dispatch_items`; thiếu hàng ném `ConflictError` với **đúng message checkout đang trả** (`Insufficient stock for variant <id>`).
   - Chưa đổi checkout/cart/product gọi các hàm này (để task 44–46); chỉ cần hàm có và đúng.
4. Đổi `throw new XxxException` trong domain/application sang lỗi chung, giữ message.
5. Bỏ provider/export cũ không còn dùng trong `inventory.module.ts`; bind `{ provide: InventoryRepository, useExisting: PrismaInventoryRepository }`.
6. Cập nhật `docs/canonical/architecture/modules/inventory.md`.

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/inventory/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`inventory`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 41, chuyển module inventory sang kiến trúc chung (`report.md`)

#### Số file trước và sau

- Trước: 5 file trong `src/modules/inventory/` (`inventory.controller.ts`, `inventory.service.ts`, `inventory.service.spec.ts`, `inventory.module.ts`, `dto/inventory.dto.ts`).
- Sau: 9 file: `inventory.module.ts`, `domain/inventory.model.ts`, `application/{admin-inventory.service.ts, admin-inventory.service.spec.ts, inventory.service.ts, ports/inventory.repository.ts}`, `infrastructure/prisma-inventory.repository.ts`, `admin/controllers/inventory.controller.ts`, `admin/dto/inventory.dto.ts`. Mọi file dưới 200 dòng.

#### Khác biệt và diễn giải so với spec

1. `InventoryService` (tên cũ, export) nay là class công khai; service Back-office đổi thành `AdminInventoryService`, không export. Không file nào ngoài module từng import `InventoryService` cũ.
2. `getAvailability(variantIds, options?)` trả một phần tử cho mỗi variant theo thứ tự đầu vào; variant chưa có dòng `inventory` trả 0/0/0 (giống checkout đang dùng `?? 0`) thay vì ném lỗi. `availableQuantity` bị chặn dưới 0 (giống `Math.max(0, ...)` của checkout). Hàm Back-office cùng tên vẫn ném `Inventory not found` và không chặn dưới 0 (giữ hành vi cũ).
3. `commitStockForOrder(orderId, lines)` nhận `lines: { variantId, quantity }[]` (không có `reservedQuantity`): service tự khoá và đọc `reservedQuantity` của từng variant (`lockForUpdate`) rồi gọi `decrementIfSufficient(variantId, quantity, reserved)` với đúng điều kiện `quantity: { gte: quantity + reserved }`; sau đó `createMany` `awaiting_dispatch_items`. Checkout hiện đọc `reservedQuantity` trước khi khoá nên task 46 có thể thấy giá trị mới hơn; không đổi hành vi hiện tại vì checkout chưa gọi hàm này.
4. Một port `InventoryRepository` có 9 phương thức. Khoá `FOR UPDATE` nằm trong `findLevels(ids, { lockForUpdate })` (SQL `... WHERE variant_id IN (...) ORDER BY variant_id FOR UPDATE`, giống `lockRows` của checkout); các luồng Back-office một variant dùng cùng hàm này thay cho câu khoá riêng lẻ trước đây (cùng ngữ nghĩa).
5. `GET /admin/inventory/:variantId` trước đây `include` thêm `variant` rồi bỏ đi (không có trong response); adapter không còn đọc quan hệ đó. Response không đổi.
6. `AdminInventoryService` nhận kiểu inline `{ delta, reason }` / `{ physicalCount }` thay vì DTO để `application/` không import DTO (DTO vẫn truyền vào được vì cùng cấu trúc).
7. `InventoryModule` bỏ `imports: [PrismaModule]` (không còn dùng; `TransactionRunner` do `PrismaModule` global cung cấp, adapter dùng `TransactionHost` của `ClsModule` global). Vẫn import `IdentityModule` cho guard.
8. Unit test: thay mock Prisma bằng `FakeInventoryRepository` (cài đặt abstract class port) và `FakeTransactionRunner`; vẫn 5 test như cũ, assertion đổi từ `ConflictException` sang `ConflictError` cùng message. Không thêm test mới.
9. Không có `max-lines` tạm thời nào liên quan inventory.

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (chỉ còn cảnh báo cũ ở `cart.service.ts`, `email-throttler.guard.ts`), `npm run lint:boundaries:check`, `npm run agents:check`, prettier trên file đã sửa: đạt.
- `npm test`: 51 file, 406 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/inventory | grep -v /infrastructure/` rỗng; `domain/` và `application/` không import HTTP exception; grep đường dẫn cũ trong `docs/` (ngoài `docs/supporting/plan/`) và `src/**/README.md` rỗng.
- `npm run test:e2e` cục bộ (đặt `ADMIN_BOOTSTRAP_PASSWORD` đủ 15 ký tự): 5 file đạt, 22 file fail với 51 `PrismaClientKnownRequestError` do DB cục bộ thiếu cột `users.interface_locale` (migrate chưa chạy, không liên quan thay đổi này). Không có e2e nào phủ `/admin/inventory`; app vẫn khởi động đủ DI và map đủ 4 route inventory. Kiểm thủ công (spec tạm đã xoá) trên DB thật: `getAvailability([...], { lockForUpdate: true })` trong `run()` chạy được và `commitStockForOrder` với variant không có tồn kho ném `Insufficient stock for variant <id>`. CI chạy đủ e2e.

#### Bug phát hiện, không sửa

- Hai route `GET /admin/inventory/:variantId` và `POST .../adjust|counts` không dùng `ParseUUIDPipe`; id không phải UUID chạm DB và ra lỗi Prisma (hành vi cũ, giữ nguyên).
- `GET /admin/inventory/:variantId` và các route khác dùng `@ApiTags('Inventory')` chuỗi thô thay vì `API_TAGS` như module khác (giữ vì Swagger không được đổi).

#### Sửa theo code review

- `getAvailability(..., { lockForUpdate: true })` ngoài giao dịch nay ném `Error` thường (kiểm tra `isTransactionActive()` nằm ở adapter, `application/` không import nestjs-cls).
- `commitStockForOrder` từ chối `quantity` không phải số nguyên dương và `variantId` trùng bằng `InvalidInputError`; đường thiếu hàng giữ nguyên. Không thêm ghi `inventory_movements` (checkout hiện không ghi; chờ quyết định của người dùng).
- JSDoc của `InventoryService` nêu rõ: thiếu dòng tồn kho trả 0/0/0, `availableQuantity` chặn dưới 0, `lockForUpdate` chỉ dùng trong `TransactionRunner.run()`, khoá theo `variant_id` tăng dần. `AdminInventoryService` có chú thích vì sao `delta` sai vẫn trả 409.

##### Ghi nhận, không sửa

- Race có sẵn trong `confirmCount`: đọc count và kiểm tra `confirmedAt` diễn ra trước khi khoá dòng tồn kho, hai lần confirm đồng thời có thể áp dụng hai lần; nên làm task sửa riêng.
- Thiếu `ParseUUIDPipe` và `@ApiTags('Inventory')` chuỗi thô: sửa sẽ đổi hành vi/Swagger nên giữ nguyên.
- Chưa có test cho `InventoryService` công khai và `PrismaInventoryRepository` (giai đoạn test được hoãn).
