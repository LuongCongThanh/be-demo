# Matt Pocock Skills — guide

> **Phiên bản:** danh mục theo nhánh `main` của `mattpocock/skills` tại commit `0cf239c` (2026-12-16), gồm 39 skill: 27 skill trong plugin, 3 skill misc và 9 skill in-progress. Bản phát hành mới nhất là plugin 1.3.2; các thay đổi chưa phát hành nằm ở mục [Thay đổi trên `main` sau 1.3.2](#thay-đổi-trên-main-sau-132). Xem [repo và changelog upstream](https://github.com/mattpocock/skills).

## Chọn workflow

- **Yêu cầu còn mơ hồ:** `grill-with-docs` → `to-spec` → `to-tickets`.
- **Ticket nhỏ hoặc đã rõ:** `implement` dùng TDD, kiểm tra và review trong luồng làm việc.
- **Spec gồm nhiều ticket:** `implement-spec` điều phối task graph và các implementer trên worktree, rồi tích hợp và review.
- **Bug khó:** `diagnosing-bugs` tạo vòng tái hiện ngắn để tìm nguyên nhân; `triage` dành cho issue/PR bên ngoài chưa sẵn sàng làm.
- **Việc lớn, chưa biết hướng:** `wayfinder` chia bài toán thành các quyết định có thể giải lần lượt.
- **Hoàn tất thay đổi:** `code-review` kiểm tra diff, `pr` cấu trúc body, `retro` đề xuất cải thiện môi trường làm việc.
- **Chưa biết chọn skill nào:** `ask-matt` định tuyến tới skill/flow phù hợp.

Với Claude Code, skill của plugin có thể gọi theo dạng `/mattpocock-skills:<skill>`. Skill `user-invoked` cần được gọi trực tiếp; skill `model-invocable` có thể được agent tự chọn khi phù hợp. Skill misc và in-progress không nằm trong plugin, cần cài riêng ở mức global bằng `npx skills@latest add mattpocock/skills --skill=<tên> -g`. Skill của repo thì theo quy trình trong `AGENTS.md`.

Skill cài toàn cục theo `docs/agents/global-skills.md` dùng được ở cả ba agent: gọi `/<skill>` trong Claude Code và Copilot, `$<skill>` trong Codex. Máy chưa cài thì chưa có. `claude-handoff` và `git-guardrails-claude-code` chỉ dành cho Claude Code.

## Thay đổi trên `main` sau 1.3.2

Plugin 1.3.2 chưa có các thay đổi này. Bản cài toàn cục bằng `npx skills` (xem `docs/agents/global-skills.md`) đã có thay đổi tương ứng.

**Thêm, đổi tên, gỡ bỏ**

- **Thêm `perfect-docs`** (in-progress): tiêu chuẩn đích cho trang tài liệu của thư viện.
- **Thêm `software-factory`** (in-progress, user-invoked): bộ từ vựng để thiết kế software factory.
- **Đổi tên `chief-of-staff` thành `ea`** (in-progress): nội dung được viết lại quanh hai việc là giao việc cho subagent và ghi nhớ vào wiki. Bản cài cũ vẫn mang tên `chief-of-staff`.
- **Gỡ `setup-pre-commit`** (misc), không có skill thay thế: bước cuối của skill commit mọi file đang thay đổi, kể cả việc dở dang không liên quan. Upstream gợi ý yêu cầu agent cấu hình Husky và lint-staged trực tiếp, hoặc giữ bản đã cài; nếu giữ, hãy kiểm tra `git status` trước khi chạy.

**Đổi hành vi (các thay đổi chính)**

- **`implement`**: lấy cả spec của ticket, commit trước rồi mới gọi `code-review` trên các commit của session; phần sửa sau review nằm ở commit riêng.
- **`implement-spec`**: dùng subagent mới cho từng ticket và cho phần sửa sau review; agent chính giao cả việc debug, đăng báo cáo review lên PR và viết lại PR body trước khi đánh dấu ready.
- **`code-review`**: review cả thay đổi chưa commit (staged, unstaged, file mới) và bỏ giới hạn 400 từ của báo cáo subagent.
- **`grilling`**: không đặt câu hỏi khi subagent còn đang tìm hiểu; chỉ kết thúc khi mọi dữ kiện đã được tra cứu.
- **`domain-modeling`**: khi quyết định bị đảo ngược, tạo ADR mới nêu cách làm đã bỏ và xoá ADR cũ; ADR không còn trường Status. Trong `be-demo`, [`docs-structure.md`](../../docs/agents/docs-structure.md) được ưu tiên: giữ ADR cũ, giữ `status` và liên kết `supersedes`/`superseded-by`.
- **`improve-codebase-architecture`**: nạp `domain-modeling` trước khi phỏng vấn.
- **`prototype`**: bắt buộc đọc `LOGIC.md` hoặc `UI.md` trước khi dựng prototype.
- **`to-tickets`**: chỉ ghi mục Parent khi có issue cha, kèm tiêu đề của issue đó.
- **`wayfinder`**: ghi quyết định đã chốt vào mục “Decisions so far”.
- **`setup-matt-pocock-skills`**: đề xuất `GLOSSARY-MAP.md` theo bounded context.
- **`tdd`**: bổ sung anti-pattern mock bị lệch so với code thật.
- **`handoff`**: ghi ngày giờ ở đầu tài liệu và nhắc agent kế tiếp kiểm tra lại branch, PR, issue.
- **`teach`**: chỉ trích dẫn URL đã mở trong session.
- **`setup-ts-deep-modules`**: phát hiện cả deep import dạng `import type`.

## Dùng trong `be-demo`

| Tình huống                             | Skill và kết quả mong đợi                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Chốt yêu cầu cho feature ecommerce     | `grill-with-docs` làm rõ lựa chọn, thuật ngữ và quyết định; sau đó ghi glossary/ADR khi cần.                  |
| Chia feature lớn thành công việc       | `to-spec` tạo spec; `to-tickets` tạo các lát cắt dọc và ghi rõ blocker.                                       |
| Implement ticket đã rõ                 | `implement` làm theo TDD tại public seam, chạy kiểm tra; chỉ commit khi được yêu cầu; review đầy đủ trước PR. |
| Thực hiện cả spec nhiều ticket         | `implement-spec` điều phối task graph, worktree và tích hợp trên một nhánh.                                   |
| Bug khó tái hiện                       | `diagnosing-bugs` xác lập reproduction loop, thu hẹp lỗi và kiểm chứng fix.                                   |
| Chuẩn bị PR                            | `code-review` đánh giá Standards/Spec; `pr` viết Summary, Evidence và Merge Danger.                           |
| Làm rõ thuật ngữ hoặc ranh giới module | `domain-modeling` cập nhật ngôn ngữ domain; `codebase-design` làm rõ interface, seam và module.               |

## Backend skills trong `be-demo`

Các skill sau được cài toàn cục (danh sách và lệnh cài ở `docs/agents/global-skills.md`). Dùng prompt tự nhiên theo chủ đề; `AGENTS.md` định tuyến tới skill tương ứng nếu agent hiện tại có skill đó. `domain-modeling` là skill của Matt Pocock, cài toàn cục từ `mattpocock/skills`.

| Skill                              | Chức năng và lúc dùng                                                                                                                                                                                                       | Prompt mẫu                                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `nestjs-best-practices`            | Hướng dẫn kiến trúc và implementation NestJS: modules, dependency injection, controllers/services, security, performance, lỗi và testing. Dùng khi tạo, review hoặc refactor backend NestJS.                                | “Review module NestJS này, tập trung vào DI boundary và error handling.”                                            |
| `prisma-cli`                       | Tra cứu/lựa chọn lệnh Prisma như validate, format, generate, migrate, db và Studio. Dùng cho thao tác CLI và migration; trước khi chạy lệnh ghi DB cần xác định môi trường đích.                                            | “Kiểm tra migration status và cho biết lệnh Prisma phù hợp để tạo migration này.”                                   |
| `prisma-client-api`                | Hướng dẫn Prisma Client CRUD, filters, relations, nested writes, transactions và raw SQL. Dùng khi viết hoặc review data access trong ứng dụng.                                                                             | “Viết truy vấn Prisma lấy đơn hàng kèm items, lọc theo trạng thái và phân trang.”                                   |
| `vitest`                           | Tham chiếu tests, mocks, coverage, configuration và chọn/lọc test. Dùng khi viết hoặc sửa unit test hay cấu hình Vitest.                                                                                                    | “Viết Vitest test cho trường hợp service ném lỗi, dùng mock phù hợp với pattern hiện tại.”                          |
| `docker-compose-patterns`          | Hướng dẫn service, health checks, dependency order, volumes, networks, environment và overrides. Dùng khi chỉnh hoặc debug Compose local.                                                                                   | “Review Docker Compose của backend, kiểm tra health check cho PostgreSQL và Redis.”                                 |
| `api-security-review`              | Rà soát API theo OWASP, gồm authentication/authorization và rủi ro ở route/API config. Dùng mặc định cho review code/spec chỉ đọc; kiểm thử chủ động chỉ khi được yêu cầu rõ ràng, có quyền và target cô lập trong phạm vi. | “Review các route đăng nhập và phân quyền theo OWASP API Security Top 10; chỉ đọc code, chưa chạy payload/scanner.” |
| `domain-modeling`                  | Làm rõ thuật ngữ domain, entity boundary và quan hệ; cập nhật `GLOSSARY.md`/ADR khi quyết định đã rõ. Dùng khi khái niệm nghiệp vụ đang mơ hồ hoặc chồng nghĩa.                                                             | “Làm rõ khác biệt giữa Order status và Payment status, rồi đề xuất cập nhật glossary.”                              |
| `supabase-postgres-best-practices` | Quy tắc Postgres (Supabase biên soạn, dùng cho mọi Postgres): kiểu cột, constraint, index, migration, query chậm, `EXPLAIN`, lock, connection pool. Dùng khi đổi `prisma/schema`, viết migration hoặc tối ưu query.         | “Review `prisma/schema` theo Postgres best practices: thiếu index cho foreign key nào, kiểu cột nào chưa hợp lý?”   |
| `api-and-interface-design`         | Nguyên tắc thiết kế API ổn định: contract first, format lỗi thống nhất, validate ở biên, thêm thay vì sửa, đặt tên, phân trang, idempotency key. Dùng khi thiết kế endpoint/DTO mới hoặc đổi contract đang có.              | “Thiết kế contract cho `POST /orders` có Idempotency-Key, theo `api-rules.md` của repo.”                            |
| `github-actions-hardening`         | Rà soát bảo mật workflow GitHub Actions: script injection qua `${{ }}`, trigger đặc quyền, pin action theo SHA, `permissions:` tối thiểu, xử lý secret. Chỉ báo cáo, không tự sửa.                                          | “Audit toàn bộ `.github/workflows` với `github-actions-hardening`, xuất bảng findings theo mức độ.”                 |

Skill `prisma-database-setup` đã được gỡ khỏi repo; dùng `prisma-cli` cho lệnh CLI và `prisma-client-api` cho query. Với thay đổi schema/migration, đọc các tài liệu domain/convention liên quan và kiểm tra `DATABASE_URL`; chỉ áp dụng migration lên database khi người dùng cho phép. Với OWASP, không chạy kiểm thử chủ động lên production hoặc hệ thống không được phép.

### Cách dùng 3 skill bổ sung (cài 2026-12-06)

Gọi trực tiếp bằng `/<tên-skill>` hoặc chỉ cần mô tả nhu cầu, vì `AGENTS.md` đã định tuyến sẵn. Skill cài toàn cục ở `~/.agents/skills/` và `~/.claude/skills/`, không còn trong repo; cập nhật bằng `npx skills update -g`. Không sửa nội dung skill bên thứ ba.

**`supabase-postgres-best-practices`**: 31 rule chia theo 8 nhóm (`query-`, `conn-`, `security-`, `schema-`, `lock-`, `data-`, `monitor-`, `advanced-`) trong `references/`.

- Trước khi sửa schema: “Tôi sắp thêm bảng `ProductVariant`. Đọc rule `schema-*` và `query-*`, đề xuất kiểu cột, constraint và index trong Prisma schema.”
- Review migration: “Review SQL trong migration mới nhất ở `prisma/migrations/`: có lock bảng lâu hoặc thiếu index cho FK không?”
- Query chậm: “Endpoint list sản phẩm chậm. Dùng rule `monitor-explain-analyze` và `data-pagination`, chỉ tôi cách lấy `EXPLAIN ANALYZE` và đề xuất index hoặc cursor pagination.”
- N+1 và batch: “Kiểm tra service order có N+1 query không (rule `data-n-plus-one`), đề xuất sửa bằng `include`/`select` của Prisma.”
- Lưu ý: skill viết theo SQL thuần, nên phải chuyển kết quả thành Prisma schema (`@@index`, `@db.*`) hoặc migration SQL. Phần RLS dùng `auth.uid()` và dashboard Supabase không áp dụng cho repo này, vì phân quyền nằm ở guard NestJS. Kết hợp với `prisma-cli` để tạo/áp migration.

**`api-and-interface-design`**: nguyên tắc chung về contract.

- Endpoint mới: “Thiết kế contract cho `GET /products` (filter, sort, phân trang, format lỗi) trước khi code, đối chiếu `api-rules.md`.”
- Đổi API đang có: “Tôi muốn đổi field `price` trong response. Đánh giá theo Hyrum’s Law và ‘thêm thay vì sửa’, đề xuất cách không phá client.”
- Thanh toán/đặt hàng: “Thêm Idempotency-Key cho `POST /orders`: claim bằng unique constraint, kiểm hash payload, replay response.”
- Lưu ý: quy ước trong `docs/canonical/conventions/api-rules.md` của repo luôn được ưu tiên khi hai bên khác nhau (ví dụ format lỗi hoặc tên field). Skill có nhắc tới `deprecation-and-migration`, nhưng skill đó chưa được cài.

**`github-actions-hardening`**: review theo 7 bước, có `references/` cho injection, permissions, supply chain và mẫu báo cáo.

- Audit toàn bộ: “Dùng `github-actions-hardening` audit `.github/workflows/*.yml`, xuất bảng tổng hợp theo severity và đề xuất sửa dạng before/after.”
- Workflow cụ thể: “Kiểm tra `pr-title.yml` và `pr-body.yml`: có chèn `github.event.pull_request.title/body` thẳng vào `run:` không?”
- Viết workflow mới: “Viết workflow mới cho e2e test, secure by default: `permissions: {}` ở top-level, pin action theo SHA, `persist-credentials: false`.”
- Lưu ý: skill chỉ báo cáo, không tự sửa. Duyệt findings trước, rồi mới yêu cầu áp dụng. Với PR từ fork, kiểm tra Actions settings và quyền/token thực tế; read-only/no-secret chỉ là mặc định. Sau khi sửa workflow, chạy lại CI để kiểm chứng.

## Danh mục đầy đủ

### Trong plugin — Engineering (20)

- **`ask-matt`** — Định tuyến tình huống tới skill hoặc workflow phù hợp, từ idea-to-ship đến bug, triage, architecture và các tác vụ độc lập; đọc skill liên quan trước khi đề xuất.
- **`grill-with-docs`** — Phỏng vấn lặp để mài yêu cầu/thiết kế, làm rõ từ vựng domain và ghi quyết định vào `GLOSSARY.md` hoặc ADR khi phù hợp.
- **`to-spec`** — Tổng hợp hội thoại và hiểu biết codebase thành spec gồm vấn đề, giải pháp, stories, quyết định implement/test và phần loại trừ; xuất bản lên tracker mà không mở vòng phỏng vấn mới.
- **`to-tickets`** — Chia plan/spec thành ticket tracer-bullet theo lát cắt dọc, xác định blocker, hỏi phần thiếu và xuất bản lên tracker.
- **`triage`** — Đưa issue/PR bên ngoài qua các trạng thái phân loại và xác minh; có thể hỏi thêm yêu cầu, rồi tạo brief cho agent/người, yêu cầu thông tin hoặc đóng mục.
- **`wayfinder`** — Vẽ bản đồ các ticket quyết định cho công việc quá lớn để hoàn tất trong một session, giải từng quyết định có blocker; đầu ra là quyết định để tiến tới implementation.
- **`implement`** — Thực hiện ticket/spec trong context hiện tại hoặc mới; lấy ticket kèm spec, dùng TDD tại seam đã thống nhất, chạy typecheck/test, commit rồi review các commit của session.
- **`implement-spec`** — Điều phối toàn bộ spec qua ticket graph/frontier, mỗi ticket một subagent mới trên worktree; tích hợp về một nhánh, chạy review cuối, đăng báo cáo review và viết lại PR body, cập nhật ticket và dọn worktree.
- **`tdd`** — Phát triển theo vòng đỏ→xanh tại public interface đã thống nhất, kiểm tra hành vi thay vì chi tiết implementation và làm từng lát cắt dọc.
- **`prototype`** — Tạo prototype logic/UI có thể chạy nhưng bỏ đi sau đó, để kiểm chứng state model, logic hoặc hướng thiết kế trước khi quyết định build thật.
- **`diagnosing-bugs`** — Tìm nguyên nhân bug khó hoặc regression bằng vòng phản hồi tái hiện ngắn; tái hiện, thu hẹp, instrument và kiểm chứng thay vì đoán trước.
- **`code-review`** — Review diff từ commit/branch/tag/base rõ ràng, gồm cả thay đổi chưa commit, theo hai trục Standards và Spec; chạy hai subagent song song rồi báo findings cạnh nhau.
- **`retro`** — Nhìn lại một session và đề xuất cải thiện navigation, automated checks, coding standards, chỉ dẫn agent, tool economy hoặc thông tin; không sửa code sản phẩm.
- **`domain-modeling`** — Làm rõ thuật ngữ mơ hồ/chồng nghĩa, kiểm tra bằng tình huống domain, cập nhật `GLOSSARY.md` và tạo/chỉnh ADR khi có quyết định đáng ghi; quyết định bị đảo ngược thì ghi ADR mới (trong `be-demo` vẫn giữ ADR cũ).
- **`codebase-design`** — Cung cấp từ vựng và nguyên tắc deep module để thiết kế interface, seam, adapter, testability, locality và khả năng điều hướng code.
- **`improve-codebase-architecture`** — Quét codebase tìm cơ hội đào sâu module, trình bày ứng viên trong báo cáo HTML và phỏng vấn để chọn một cải tiến.
- **`pr`** — Soạn PR body gồm Summary, Evidence và Merge Danger; chọn visual ngắn nhất giúp hiểu diff và đánh giá rủi ro/khả năng đảo ngược khi merge.
- **`research`** — Giao background agent điều tra bằng nguồn tin cậy/primary sources, kiểm chứng claim và lưu báo cáo Markdown có trích dẫn trong hoặc cạnh repo.
- **`wizard`** — Sinh Bash wizard tương tác đã kiểm chứng để hướng dẫn các bước cần con người làm như provisioning, credentials, dashboard, migration/cutover; không tự làm thay các bước đó.
- **`setup-matt-pocock-skills`** — Cấu hình repo một lần cho các skill engineering: issue tracker, triage labels, bố cục tài liệu domain và quy ước agent skill.

### Trong plugin — Productivity (7)

- **`grill-me`** — Dùng phương pháp `grilling` để phỏng vấn mài sắc kế hoạch/thiết kế khi không cần trạng thái repo hay tài liệu glossary/ADR tại chỗ.
- **`grilling`** — Phỏng vấn theo vòng và decision frontier: hỏi các câu đã đủ điều kiện, đề xuất mặc định, tra cứu đủ dữ kiện trước khi kết thúc và để người dùng quyết định.
- **`handoff`** — Nén hội thoại thành handoff Markdown tạm thời có ghi ngày giờ cho agent/người khác, có tóm tắt, artifact, skill gợi ý và redaction dữ liệu nhạy cảm.
- **`teach`** — Tạo workspace học nhiều session với kế hoạch, bài tập, lesson, ghi chú/tài liệu và theo dõi fluency/kiến thức.
- **`to-questionnaire`** — Khi câu trả lời nằm ở người khác, xác định người nhận và khoảng trống cần hỏi rồi tạo questionnaire để họ điền.
- **`wait-what`** — Dừng luồng khi câu trả lời chưa rõ, hỏi thêm context và diễn giải lại bằng ngôn ngữ đơn giản dựa trên glossary của project.
- **`writing-for-agents`** — Hướng dẫn viết skill, `AGENTS.md`/`CLAUDE.md` và tài liệu được trỏ tới sao cho rõ điều kiện tải, phân tầng thông tin và giảm nội dung thừa.

### Cài riêng ngoài plugin — Misc (3)

- **`git-guardrails-claude-code`** — Cài Claude Code hooks chặn trước các thao tác Git nguy hiểm như push, reset, clean hoặc xoá branch; cấu hình phạm vi và xác minh hook.
- **`migrate-to-shoehorn`** — Chuyển test fixtures/assertion dùng `as` sang `@total-typescript/shoehorn` (`fromPartial()`/`fromAny()`), giữ nguyên setup còn lại và kiểm tra kết quả.
- **`scaffold-exercises`** — Tạo cây thư mục bài tập gồm section/problem/solution/explainer cùng metadata và file cần thiết, bảo đảm qua lint.

### Cài riêng ngoài plugin — In-progress (9)

- **`claude-handoff`** — Tóm tắt và redact context, lưu handoff tạm thời rồi khởi chạy Claude background agent với nhiệm vụ tiếp tục đã đặt tên.
- **`ea`** — Trợ lý điều hành (tên cũ `chief-of-staff`): giao việc cho subagent mới, báo lại kết quả và quyết định cần người dùng chốt, ghi nhớ vào wiki có ngày và commit, đề xuất cải thiện môi trường khi gặp trở ngại.
- **`loop-me`** — Phỏng vấn để khám phá các workflow lặp lại, chuyển chúng thành đặc tả trong `workflows/` và giữ `NOTES.md` làm nơi lưu facts/thuật ngữ.
- **`perfect-docs`** — Tiêu chuẩn đích cho trang tài liệu của thư viện: quick start, Learn, Guides và Reference, mỗi dữ kiện chỉ có một nơi; kèm các kiểm tra tự động cho ví dụ code, độ phủ export, liên kết và redirect. Agent có thể tự chọn.
- **`setup-ts-deep-modules`** — Cấu hình dependency-cruiser cho TypeScript để chỉ lộ entry point, kiểm tra boundary/cycle, thêm ví dụ và chứng minh rule qua lượt fail/pass.
- **`software-factory`** — Chuẩn hoá từ vựng và thiết kế factory gồm task, trigger, run, runner, service, orchestrator, brake, ticket source và observability.
- **`writing-beats`** — Từ chất liệu đã có, chọn các nhịp nội dung có căn cứ, cùng người dùng viết từng nhịp và dừng ở điểm kết tự nhiên.
- **`writing-fragments`** — Khám phá chất liệu bằng phỏng vấn và ghi nối tiếp các fragment đa dạng vào file Markdown thô, chưa ép thành cấu trúc.
- **`writing-shape`** — Đọc kho chất liệu thô, chọn góc viết, kiểm chứng khái niệm và định hình bài riêng theo từng đoạn/khối.
