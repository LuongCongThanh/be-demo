---
status: done
pr: #142
blocked-by:
  - 38-architecture-standard-docs
---

# Nền móng dùng chung cho kiến trúc mới

## Yêu cầu

**Blocked by:** 38-architecture-standard-docs

**What to build:** Các thành phần dùng chung mà mọi module cần trước khi chuyển đổi: bộ lỗi nghiệp vụ, `TransactionRunner`, port dùng chung cho Idempotency/Mail/Storage/Audit. **Chưa chuyển module nghiệp vụ nào**; hành vi app không đổi.

**Quyết định nguồn:** [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md), [Thư viện transaction có chạy với NestJS 12 và Prisma 7 không](../../../archive/README.md) (đọc cả [docs/research](../../../archive/README.md) mục 4 "Wiring chạy được"), [Bản đồ chuyển đổi cho từng module](../../../archive/README.md) quy tắc 3, [Cách tách checkout](../../../archive/README.md) mục 2.

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Việc cần làm

1. **Bộ lỗi chung** `src/common/errors/business-errors.ts`: lớp gốc `BusinessError` (abstract, kế thừa `Error`, đặt `name`) và 6 lớp con `NotFoundError` (404), `ConflictError` (409), `InvalidInputError` (400), `UnprocessableError` (422), `UnauthenticatedError` (401), `ForbiddenError` (403). Không import NestJS (common không phụ thuộc framework HTTP).
2. **`AllExceptionsFilter`** (`src/http/filters/all-exceptions.filter.ts`): đổi `BusinessError` sang đúng status, `message` giữ nguyên, shape `{ statusCode, message, requestId }` giữ nguyên, log level như lỗi 4xx hiện tại. Giữ nguyên xử lý `HttpException` và Prisma error.
3. **Transaction:**
   - Cài `nestjs-cls`, `@nestjs-cls/transactional`, `@nestjs-cls/transactional-adapter-prisma` (bản đã kiểm: 7.0.2 / 4.0.2 / 2.0.2 hoặc mới hơn cùng major).
   - Đăng ký `ClsModule` với `ClsPluginTransactional` + `TransactionalAdapterPrisma<PrismaService>` (ghi rõ generic vì client sinh ở `src/generated/prisma`). Đặt middleware của Cls **trước** request-id middleware như bản đã kiểm; nếu đổi thứ tự thì kiểm lại `requestId` trong log.
   - Port `src/infrastructure/database/transaction-runner.port.ts`: `export abstract class TransactionRunner { abstract run<T>(work: () => Promise<T>, opts?: { isolationLevel?: Prisma.TransactionIsolationLevel; timeout?: number; maxWait?: number }): Promise<T>; }` (import kiểu Prisma ở đây được phép).
   - Adapter `src/infrastructure/database/cls-transaction-runner.ts` dùng `TransactionHost.withTransaction` (truyền `opts` vào đó; propagation mặc định Required = lồng nhau nhập vào giao dịch ngoài). Bind `{ provide: TransactionRunner, useExisting: ClsTransactionRunner }` trong module database, export ra toàn app.
   - Cung cấp cách để adapter Prisma lấy client hiện hành: inject `TransactionHost<TransactionalAdapterPrisma<PrismaService>>` và dùng `txHost.tx` (tự là client thường khi không có giao dịch). Chỉ code trong `infrastructure/` được dùng.
4. **Port dùng chung** (abstract class, cạnh code hạ tầng, class hiện có trở thành adapter cài đặt port):
   - `src/infrastructure/mail/mail.port.ts` (theo các method `MailService` đang được gọi).
   - `src/infrastructure/storage/storage.port.ts` (theo các method `CloudinaryClient` đang được product và Category gọi; đọc cả `category-image.storage.ts` để gộp nhu cầu).
   - `src/infrastructure/audit/audit-log.port.ts` (theo `AuditLogService`).
   - `src/infrastructure/idempotency/idempotency.port.ts` + adapter Prisma trên bảng `idempotency_keys`: `find(scope, key)`, `start(scope, key, requestHash): Promise<boolean>`, `complete(scope, key, status, response)`; adapter dùng `txHost.tx` để tham gia giao dịch. Chưa đổi checkout dùng nó (để task 46).
   - Chỉ khai báo method đang thật sự được dùng.
5. **Kiểm DI trong vitest:** viết một unit test nhỏ (được phép, vì là kiểm hạ tầng mới) dựng `Test.createTestingModule` inject port abstract class và `TransactionRunner`, chạy commit/rollback bằng giả lập hoặc DB test. Nếu vitest không có decorator metadata thì thêm `unplugin-swc` vào `vitest.config.ts` và `vitest.config.e2e.ts`; ghi kết quả vào `report.md`.

### Ràng buộc

- Không đổi bất kỳ service nghiệp vụ nào sang dùng các thành phần mới (để các task chuyển module làm).
- Không đổi response, route, Swagger. Swagger diff phải rỗng.
- Mỗi file ≤ 200 dòng.

### Tiêu chí nghiệm thu

- [ ] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt; Swagger diff rỗng.
- [ ] Ném thử từng lớp trong bộ lỗi chung qua filter cho đúng status/message (test nhỏ hoặc e2e tạm trong PR).
- [ ] `TransactionRunner.run()` commit, rollback khi throw, và lồng nhau dùng chung giao dịch (test nhỏ).
- [ ] Test xác nhận `opts.isolationLevel` (và `timeout`) được áp dụng cho giao dịch ngoài cùng.
- [ ] `requestId` vẫn đúng trong log và response lỗi khi có request đồng thời.
- [ ] Ghi chú trong `.claude/rules/module-architecture.md` rằng `src/common/errors/` và `TransactionRunner` đã có; `npm run agents:check` đạt.
- [ ] `report.md`: phiên bản thư viện, có cần SWC không, chữ ký từng port.

## Kết quả

### Report: task 39, nền móng dùng chung (`report.md`)

#### Phiên bản thư viện

`nestjs-cls` 7.0.2, `@nestjs-cls/transactional` 4.0.2, `@nestjs-cls/transactional-adapter-prisma` 2.0.2 (chạy với Nest 12.0.1, Prisma 7.10.0, vitest 5.1.0).

#### Có cần SWC không

Không. Vitest 5 dựng được DI kiểu constructor (`ConfigService`...) mà không có `unplugin-swc`; đã thử thêm rồi gỡ, `vitest.config*.ts` không đổi. Vẫn dùng `@Inject(TransactionHost)` tường minh trong adapter cho chắc.

#### Chữ ký các port

- `TransactionRunner.run<T>(work: () => Promise<T>, opts?: { isolationLevel?: Prisma.TransactionIsolationLevel; timeout?: number; maxWait?: number }): Promise<T>`. Adapter `ClsTransactionRunner` (qua `TransactionHost.withTransaction`, propagation Required). Bind trong `PrismaModule` (global).
- `MailSender` (`mail.port.ts`): `sendVerificationEmail(to, code)`, `sendPasswordResetEmail(to, rawToken)`. Adapter: `MailService`.
- `ImageStorage` (`storage.port.ts`): `publicUrl(key): string | null`, `signUpload(key, allowedFormats): SignedUpload`, `findImage(key): Promise<StoredImage | null>`, `destroy(key): Promise<void>`. Adapter: `CloudinaryClient`; `SignedUpload`/`StoredImage` chuyển sang port. Gộp đủ nhu cầu của `category-image.storage.ts` (3 method đầu) và product (`destroy`).
- `AuditLog` (`audit-log.port.ts`): `record(entry: AuditEntry): Promise<void>` (không có `tx`, `before`/`after` dùng `AuditJson` trung lập). Adapter: `AuditLogService`.
- `IdempotencyStore` (`idempotency.port.ts`): `find(scope, key): Promise<IdempotencyRecord | null>`, `start(scope, key, requestHash): Promise<boolean>` (`true` = lần gọi này tạo khoá; `ON CONFLICT DO NOTHING`), `complete(scope, key, status, response: IdempotencyJson): Promise<void>`. Adapter `PrismaIdempotencyStore` (dùng `txHost.tx`), `IdempotencyModule`.

Tên class port do task này chọn (spec chỉ cố định tên file).

#### Diễn giải

1. `AuditLogService.record` hiện nhận `tx` làm tham số đầu, còn port không có `tx` (conventions §4). Không được đổi service nghiệp vụ, nên adapter có overload: `record(entry)` (port, dùng `txHost.tx`) và `record(tx, entry)` (cũ, giữ nguyên hành vi). Task chuyển module bỏ overload cũ.
2. `start` không ném P2002 khi trùng `(scope, key)` mà trả `false` (xem "Sửa theo code review"); checkout (task 46) `find()` rồi quyết replay/409.
3. `ClsModule` cấu hình qua `createClsModule` (`src/infrastructure/database/cls.config.ts`), dùng chung App và CLI. Không dựa vào thứ tự mount của middleware Cls so với `RequestIdMiddleware`: hai `AsyncLocalStorage` độc lập nên thứ tự không ảnh hưởng tính đúng; e2e 8 request song song xác nhận `requestId` đúng ở response lỗi.
4. `TransactionRunner` nhận `opts` chỉ ảnh hưởng giao dịch ngoài cùng; `run()` lồng nhau bỏ qua `opts`.
5. Port Mail/Storage/Audit được bind cạnh class cũ trong module hạ tầng; class cũ vẫn được export để service chưa chuyển đổi tiếp tục dùng.

#### Test thêm

- `src/http/filters/all-exceptions.filter.spec.ts`: 6 lớp lỗi qua filter ra đúng status/message/shape, lớp con, HttpException.
- `src/infrastructure/database/transaction-runner.spec.ts` (không cần DB, giả lập `$transaction`): DI qua abstract class, commit, rollback, lồng nhau dùng chung, `isolationLevel`/`timeout`/`maxWait` truyền xuống, ngoài giao dịch `tx` là client thường.
- `test/system/transaction-runner.e2e-spec.ts` (PostgreSQL thật): commit, rollback, lồng nhau, `current_setting('transaction_isolation')`, `requestId` với request song song.

#### Bug thấy nhưng không sửa

- `GET /<route không tồn tại>` (không có tiền tố `/api/v1`) trả 404 thân rỗng, không có `X-Request-Id` (không qua `AllExceptionsFilter`). Chưa kiểm là có từ trước task này hay không; không do task này chủ ý.
- `.env` local có `ADMIN_BOOTSTRAP_PASSWORD` ngắn hơn 15 ký tự nên `createTestApp()` fail validate; chạy e2e local cần đặt giá trị như CI.
- Cảnh báo lint `no-explicit-any` / unused import có sẵn trong `cart.service.ts`, `email-throttler.guard.ts`.

#### Sửa theo code review

1. **CLI boot.** `CliModule` thiếu `ClsModule` nên `TransactionHost` không resolve được (đã tái hiện: `UnknownDependenciesException` ở `ClsTransactionRunner`). Tách `createClsModule({ mountMiddleware })` vào `src/infrastructure/database/cls.config.ts`; App dùng `mountMiddleware: true`, CLI `false`. `src/cli.ts` chạy lệnh trong `ClsService.run(...)`; e2e CLI cũng bọc như vậy. Đã boot `node dist/cli.js create-admin` thật (exit 2 usage, không lỗi DI). Quy tắc: mọi entry point không phải HTTP (CLI, scheduler, job) phải tự chạy trong `ClsService.run` thì `txHost.tx` mới dùng được.
2. **`IdempotencyStore.start`** trả `Promise<boolean>`: `createMany({ skipDuplicates: true })` (`ON CONFLICT DO NOTHING`), `true` nếu `count === 1`. Không còn P2002 làm hỏng (25P02) giao dịch đang mở nên caller `find()` tiếp được. Cập nhật port, spec task 39, spec task 46, convention; có e2e.
3. **`complete`**: `response` `null` lưu `Prisma.JsonNull`; dùng `updateMany` và ném `Error` thường (lỗi hạ tầng, ra 500) nếu khoá chưa `start`, không phụ thuộc P2025. `IdempotencyJson` đổi cho cùng dạng `Prisma.JsonValue` nên `find()` không còn ép kiểu.
4. **`AllExceptionsFilter`**: `BusinessError` chưa ánh xạ trả 500 + `Internal server error` (message thật chỉ vào log qua stack). Thêm case vào spec.
5. **`AuditLogService.record`** phân biệt overload bằng type guard `'auditLog' in value` thay vì `second ?`, bỏ các `as`; chỉ còn một `second!` ở nhánh legacy.
6. **Comment `app.module.ts`**: bỏ lời khẳng định thứ tự mount; chỉ nêu điều thực sự được bảo đảm (hai ALS độc lập).
7. **`ClsTransactionRunner.run`**: log `warn` (Logger của Nest) khi có `opts` mà đang trong giao dịch (`isTransactionActive()`). Thư viện cũng tự warn một dòng tương tự, nên có hai dòng log; chấp nhận. Không tự retry P2034 (caller chịu trách nhiệm, theo ghi chú ticket 05).
