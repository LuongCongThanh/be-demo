---
status: done
pr: #141
blocked-by: []
---

# Viết tài liệu chuẩn kiến trúc module

## Yêu cầu

**Blocked by:** —

**What to build:** Bộ tài liệu chuẩn duy nhất trong `docs/canonical/conventions/` mô tả kiến trúc chung cho mọi module (ADR 0015), thay cho hai tài liệu Category v1.6, và gỡ mọi mâu thuẫn trong các tài liệu hiện có. **Chỉ sửa tài liệu**, không sửa code `src/`.

**Quyết định nguồn:** [Bộ tài liệu chuẩn cho toàn src](../../../archive/README.md) (kể cả hai mục Bổ sung), [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md), [Ownership dữ liệu cho cart và checkout](../../../archive/README.md), [Bộ luật lint bắt buộc và lộ trình bật](../../../archive/README.md).

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Việc cần làm

1. Tạo `docs/canonical/conventions/module-architecture-conventions.md` (tiếng Việt, thuật ngữ kỹ thuật giữ tiếng Anh) gồm:
   - Bộ khung thư mục A': `domain/`, `application/` (+ `ports/`), `infrastructure/`, `presentation/`, `admin/` (= bề mặt Back-office, không phải Vai trò Admin), `storefront/`, `<module>.module.ts`. Viết dạng **bảng tên thư mục + vai trò**, **không vẽ cây cụ thể** của module thật; trỏ sang `src/modules/catalog/category/` làm ví dụ.
   - 4 dạng dữ liệu (Domain Model `type` thuần, Application Result, Persistence Record chỉ ở `infrastructure/`, DTO chỉ ở bề mặt).
   - Port: một Persistence Port mỗi feature, `abstract class` làm token, port dùng chung cho Mail/Storage/Audit/Idempotency ở `src/infrastructure/**/*.port.ts`, port riêng cho I/O của module, không port cho thư viện thuần.
   - Lỗi: bộ lỗi chung `src/common/errors/`, filter đổi sang HTTP, tầng HTTP vẫn dùng exception NestJS.
   - Transaction: `TransactionRunner.run()`, adapter tự nhập giao dịch, không `tx` qua port, không `@Transactional()` ở service, lồng nhau nhập vào giao dịch ngoài, không gọi ra ngoài trong giao dịch, khoá dòng ở module chủ qua `{ lockForUpdate: true }`.
   - Ranh giới module/feature, class công khai duy nhất `application/<module>.service.ts`, chiều gọi một chiều (lấy nguyên từ ticket 06).
   - Giới hạn 150/200 dòng và các miễn trừ.
   - Danh sách 7 luật lint (ticket 08).
2. Đưa phần riêng của doc 02 v1.6 (TypeScript, async, concurrency, logging, bảo mật, checklist review PR, Definition of Done) vào file convention phù hợp hoặc một file `docs/canonical/conventions/code-quality-conventions.md`; bỏ phần lặp với `api-rules.md`, `error-logging-conventions.md`, `coding-style-conventions.md`.
3. **Xoá** hai file `01-category-folder-structure-convention-v1.6.md` và `02-category-clean-code-quality-convention-v1.6.md` trong `docs/supporting/archive/`; sửa mọi link trỏ tới chúng (`grep -rn "refactor/0[12]-category" docs src .claude .github AGENTS.md` → rỗng).
4. Bỏ mọi câu "Category là ngoại lệ" trong `docs/canonical/conventions/README.md`, `coding-style-conventions.md` §2.1–§2.3, `api-rules.md` R2/R3/R6/R7, `prisma-conventions.md` §4; thay bố cục `controllers/admin`, `services/storefront` ở coding-style §2.2 bằng bộ khung A'. Sửa R7 ("trả thẳng Prisma type"): không còn hợp lệ. Sửa câu ngưỡng dòng trong `02-modules.md` và coding-style.
5. Sửa `docs/canonical/architecture/02-modules.md` §2 đoạn cuối và `docs/canonical/architecture/04-data-consistency.md`: bỏ "truyền `Prisma.TransactionClient`", thay bằng `TransactionRunner`.
6. Thêm `module-architecture-conventions.md` vào bảng thứ tự đọc của `docs/canonical/conventions/README.md`.
7. Đổi dẫn chiếu trong `.claude/rules/module-architecture.md` sang tài liệu mới (giữ mục Migration status), chạy `npm run agents:check`.

### Tiêu chí nghiệm thu

- [ ] Một chủ đề chỉ có một nguồn chuẩn; không còn câu nào nói Category là ngoại lệ hay "không cần Repository" mà không dẫn chiếu kiến trúc mới.
- [ ] Không file nào link tới hai doc v1.6 đã xoá.
- [ ] Nội dung khớp từng quyết định trong các ticket nguồn; chỗ nào phải diễn giải thêm thì ghi vào `report.md`.
- [ ] `npm run agents:check` và `npm run format:check` đạt (với file markdown đã sửa).
- [ ] Không sửa file trong `src/` ngoài `src/**/README.md` nếu cần cập nhật link.

## Kết quả

### Báo cáo: Viết tài liệu chuẩn kiến trúc module (`report.md`)

#### Đã thay đổi

- Tạo `docs/canonical/conventions/module-architecture-conventions.md`: bộ khung A' dạng bảng, 4 dạng dữ liệu, Port/DI, lỗi chung, `TransactionRunner`, ranh giới module/feature, giới hạn 150/200 dòng, 7 luật lint và lộ trình bật.
- Tạo `docs/canonical/conventions/code-quality-conventions.md`: phần riêng của doc 02 v1.6 (nguyên tắc, TypeScript, async, concurrency, bảo mật, API tương thích ngược, kiểm thử, checklist review PR, Definition of Done). Phần trùng với `api-rules.md`, `error-logging-conventions.md`, `coding-style-conventions.md` chỉ dẫn chiếu.
- Xoá hai doc Category v1.6 trong `docs/supporting/archive/`; sửa mọi link (kể cả các tài liệu wayfinding lịch sử và `src/modules/catalog/README.md`). `grep -rn "refactor/0[12]-category" docs src .claude .github AGENTS.md` rỗng.
- Bỏ các câu "Category là ngoại lệ" ở `docs/canonical/conventions/README.md`, `coding-style-conventions.md` §2.1–§2.3, §2.6 và §7, `api-rules.md` R2/R3/R4/R6/R7/R10, `prisma-conventions.md` đầu file/§4/§4.1, `error-logging-conventions.md` §1/§5, `api-crud-walkthrough.md` đầu file.
- `docs/canonical/architecture/02-modules.md` (§2 đoạn cuối, §3, §3.1, §4 đoạn Category, comment cây) và `04-data-consistency.md` §1: `TransactionRunner` thay cho `Prisma.TransactionClient`.
- `docs/canonical/conventions/README.md`: thêm hai file mới vào bảng thứ tự đọc (đánh lại số thứ tự).
- `.claude/rules/module-architecture.md`: đổi dẫn chiếu sang tài liệu mới; giữ nguyên Migration status. `npm run agents:check` đạt.

#### Chỗ phải diễn giải thêm ngoài ticket

1. `04-data-consistency.md` không hề chứa câu "truyền `Prisma.TransactionClient`" (chỉ `02-modules.md` §2 có). Tôi thêm một gạch đầu dòng ở §1 nêu cách mở giao dịch mới thay vì xoá một câu không tồn tại.
2. Thư mục `testing/` (helper test dùng chung, đang có ở Category) không nằm trong bộ khung A' của ticket. Tôi ghi nó như quy ước phụ ở §2 của file chuẩn, không đưa vào bảng khung.
3. Tên file port: `<tên>.repository.ts` cho Persistence Port, `<tên>.port.ts` cho port I/O khác, adapter `prisma-<tên>.repository.ts` (suy từ rule agent và code Category); ticket chưa nêu.
4. `docs/agents/workspace.md` (quy trình Contract Version) không có trong repo này nên không link; phần API contract ở code-quality dẫn tới `03-api.md`.
5. Các câu chuyển tiếp trong `.claude/rules/prisma-schema.md`, `api-conventions.md`, `error-logging.md`, `coding-style.md` được để nguyên: ticket 09 giao việc gỡ chúng cho task 49 (khi mọi module đã chuyển đổi).
6. Tài liệu chuẩn mô tả kiến trúc đích cho mọi module nhưng code chưa có `src/common/errors/`, `TransactionRunner`, port dùng chung, script sinh luật lint (task 39–40). Mỗi file đều có câu dẫn tới mục Migration status để người đọc biết module chưa chuyển đổi giữ cấu trúc cũ.
7. Tôi sửa `spec.md` của chính task 38 (đổi chuỗi đường dẫn đầy đủ của hai doc đã xoá sang tên file ngắn) vì nếu không `grep` nghiệm thu không bao giờ rỗng.

#### Mâu thuẫn/việc chưa sửa (ngoài phạm vi)

- `api-crud-walkthrough.md`: code mẫu service/test vẫn gọi `PrismaService` và ném `NotFoundException`. Đã thêm ghi chú đầu file, chưa viết lại mẫu; nên giao cho task chuyển module hoặc task 49.
- `docs/canonical/architecture/02-modules.md` §4.1/§4.2 vẫn vẽ cây cũ (`controllers/storefront`, `services/...`) và liệt kê "mỗi module export đúng một service public" kèm `CartService`...; cây đích sẽ đúng khi từng module được chuyển (quy tắc cập nhật cùng PR).
- `npm run format:check` toàn repo báo 7 file `.ts` trong `src/` (ví dụ `cart.controller.ts`) lệch format từ trước, không thuộc task này; tất cả markdown đã sửa đều đạt `prettier --check`.

#### Sửa theo code review

1. Đánh dấu trạng thái đích: `module-architecture-conventions.md` có mục "Trạng thái triển khai" ở đầu và marker "(có từ task 39)" / "(có từ task 40)" cho `src/common/errors/`, `TransactionRunner`, `nestjs-cls`, script sinh lint và `max-lines`; cùng marker ở api-rules R2/R4, error-logging §5, code-quality §13–14 và prisma-conventions §4.1.
2. `docs/canonical/architecture/modules/*.md`: bỏ tham số `tx` khỏi mọi chữ ký công khai (`inventory`, `cart`, `pricing`, `identity`, `catalog`, `compliance`, `fulfillment`, `payments`, `refunds-returns`, `admin-config`, `ordering`) và các sơ đồ tuần tự; thêm câu giải thích caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module chủ bảng tự nhập vào giao dịch. Giữ nguyên `AuditLogService.record(tx, entry)` ở `02-modules.md` và `11-database.md` vì đó mô tả file hiện có (as-built); port Audit mới do task 39 định hình.
3. Đặt tên rõ file port: `src/infrastructure/database/transaction-runner.port.ts`.
4. Giới hạn phạm vi: api-rules R2/R3/R4/R7 và các mục kiến trúc trong checklist, cùng code-quality §14, có qualifier "với module mới hoặc đã chuyển đổi (xem Migration status)".
5. Chưa đụng (chờ quyết định người dùng): §7 gọi chéo feature cùng module, và tuỳ chọn isolation level/timeout của `TransactionRunner.run()`.

##### Quyết định bổ sung 2026-11-27

- Cross-feature (§7, luật lint 6): feature được import thêm đúng `application/<feature>.service.ts` của feature khác trong cùng module. Cập nhật convention §7/§9, rule agent, spec task 40, ticket 02.
- `TransactionRunner.run(work, opts?)` có `isolationLevel`/`timeout`/`maxWait`; service chọn isolation, nơi mở giao dịch retry `P2034`. Cập nhật convention §6, prisma §4.1, spec task 39 (chữ ký port, adapter truyền `opts` vào `withTransaction`), ticket 05.
