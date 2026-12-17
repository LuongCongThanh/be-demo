# Hướng dẫn Skills & MCP đã cài đặt (global)

Tài liệu này liệt kê các skill/MCP đã được cài **toàn cục** (dùng được ở mọi project, mọi thư mục), nhóm theo **repo nguồn**, cùng chức năng, cách dùng và trường hợp phù hợp nhất. Cài đặt lần đầu ngày 2026-09-15; đối chiếu và cập nhật với upstream ngày 2026-12-17.

| Repo                     | Upstream đã đối chiếu (2026-12-17) | Cách cài trên máy                                                                                                                                                                                                     |
| ------------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `obra/superpowers`       | `522986d`, bản v7.1.0              | Plugin `superpowers@superpowers-marketplace` 7.1.0 (gọi `superpowers:<tên>`); bản copy tĩnh chỉ còn `using-git-worktrees`                                                                                             |
| `anthropics/skills`      | `c82f95b`                          | Bản copy tĩnh, đủ 19 skill: `docx`, `pdf`, `pptx`, `xlsx` đồng bộ và 12 skill cài lại từ upstream ngày 2026-12-17; `slack-gif-creator`, `academy-guide`, `discernment-nudge` giữ bản 2026-09-15 vì upstream không đổi |
| `wondelai/skills`        | `436074a`                          | Bản copy tĩnh, đủ 66 skill (thêm `harness-audit`, cài lại `clean-code` và `domain-driven-design` ngày 2026-12-17)                                                                                                     |
| `blader/humanizer`       | `a7d8ee0`, bản 5.0.0               | Git clone trong `C:\Users\SMD415 - ThanhLuong\.claude\skills\humanizer`                                                                                                                                               |
| `hardikpandya/stop-slop` | `8da1f03`                          | Bản copy tĩnh, không có thay đổi mới                                                                                                                                                                                  |
| `czlonkowski/n8n-mcp`    | `e3e70ba`, bản 2.107.0             | MCP qua `npx -y n8n-mcp`, tự lấy bản mới khi cache npx hết hạn                                                                                                                                                        |

## Vị trí cài đặt

- **Skills:** `C:\Users\SMD415 - ThanhLuong\.claude\skills\<tên-skill>\SKILL.md` — các bản copy tĩnh từ repo nguồn (xem bảng trên để biết skill nào nằm ở đây, skill nào đến từ plugin). Skill từ plugin được gọi kèm tiền tố (`superpowers:<tên>`, `agentic-awesome-skills:<tên>`) nên không đè lên bản copy tĩnh cùng tên. Riêng `using-git-worktrees` có cả bản copy tĩnh (2026-09-15, chưa có phần dọn worktree mới) lẫn `superpowers:using-git-worktrees` trong plugin: nên dùng bản plugin.
- **MCP:** `czlonkowski/n8n-mcp` được thêm bằng `claude mcp add --scope user n8n-mcp -- npx -y n8n-mcp` → có hiệu lực ở **user config**, dùng được mọi project. Trạng thái: đã kết nối (`✔ Connected`).
  - Hiện chạy ở chế độ **chỉ tra cứu tài liệu node/template** (không có `N8N_API_URL` / `N8N_API_KEY`). Muốn cho phép tạo/sửa/chạy thử workflow trên một instance n8n thật, chạy:
    `claude mcp add --scope user n8n-mcp -e N8N_API_URL=https://<instance>/api/v1 -e N8N_API_KEY=<key> -- npx -y n8n-mcp`
    (ghi đè server hiện có). Chỉ làm việc này trên môi trường n8n thử nghiệm trước.
  - Gọi bằng cách nhắc tới n8n / workflow / node trong hội thoại — Claude Code sẽ tự dùng tool MCP tương ứng, không cần `/` command.

## Cách gọi skill

Gõ `/<tên-skill>` với skill copy tĩnh (ví dụ `/refactoring-ui`), `/<plugin>:<tên-skill>` với skill từ plugin (ví dụ `/superpowers:brainstorming`), hoặc chỉ cần mô tả đúng nhu cầu — mô tả kích hoạt (trigger) trong `SKILL.md` sẽ khiến Claude tự chọn skill phù hợp mà không cần gõ lệnh.

---

## Repo 1/5 — `obra/superpowers` (15 skill): quy trình kỹ thuật phần mềm

Cài qua plugin, gọi bằng `superpowers:<tên>`. Từ 2026-09-15 upstream đã đổi cách `executing-plans` chạy (v6.4.1: chạy hết plan rồi review một lần ở cuối), viết lại `brainstorming` (v7.0.0, hỏi ít câu hơn ở v7.1.0), rút gọn plan của `writing-plans` và làm việc dọn worktree an toàn hơn.

| Skill                            | Chức năng                                                                                                                                                                    | Dùng tốt nhất khi                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `brainstorming`                  | Bắt buộc chạy trước mọi việc "sáng tạo" (tính năng mới, component mới) để làm rõ ý định, yêu cầu, thiết kế trước khi code.                                                   | Trước khi bắt đầu một tính năng/thay đổi hành vi chưa rõ ràng.      |
| `writing-plans`                  | Biến spec/yêu cầu thành plan nhiều bước trước khi đụng code.                                                                                                                 | Task nhiều bước, cần checkpoint rõ ràng.                            |
| `executing-plans`                | Thực thi trọn một plan đã viết sẵn, review một lần ở cuối.                                                                                                                   | Tiếp tục một plan ở phiên làm việc khác.                            |
| `subagent-driven-development`    | Triển khai plan có các task độc lập ngay trong phiên hiện tại (không tách phiên).                                                                                            | Plan có nhiều việc độc lập, muốn song song hoá trong 1 session.     |
| `dispatching-parallel-agents`    | Giao 2+ việc độc lập (không phụ thuộc lẫn nhau) cho nhiều agent chạy song song.                                                                                              | Có ≥2 task rời rạc, không chia sẻ state.                            |
| `test-driven-development`        | TDD: viết test trước khi viết code, cho mọi feature/bugfix.                                                                                                                  | Bất kỳ lúc nào viết code mới — mặc định nên bật.                    |
| `systematic-debugging`           | Quy trình chẩn đoán có hệ thống trước khi đề xuất fix.                                                                                                                       | Gặp bug, test fail, hoặc hành vi bất thường.                        |
| `verification-before-completion` | Bắt buộc chạy lệnh kiểm chứng (test/build) và đọc kết quả trước khi tuyên bố "đã xong".                                                                                      | Trước khi commit, tạo PR, hoặc báo cáo hoàn thành.                  |
| `requesting-code-review`         | Xin review sau khi hoàn thành task/feature lớn, trước khi merge.                                                                                                             | Muốn xác nhận công việc đáp ứng yêu cầu trước khi merge.            |
| `receiving-code-review`          | Xử lý phản hồi code review một cách nghiêm túc (không đồng ý cho có), yêu cầu xác minh kỹ thuật thay vì làm theo mù quáng.                                                   | Nhận feedback không rõ ràng hoặc có vẻ sai kỹ thuật.                |
| `using-git-worktrees`            | Tạo workspace cô lập (git worktree) cho một nhánh việc mới.                                                                                                                  | Bắt đầu feature cần tách biệt khỏi workspace hiện tại.              |
| `finishing-a-development-branch` | Quyết định cách tích hợp nhánh khi việc đã xong và test pass.                                                                                                                | Xong việc, cần merge/PR/dọn nhánh.                                  |
| `using-superpowers`              | Meta-skill: thiết lập cách tìm và dùng skill khác ngay từ đầu hội thoại.                                                                                                     | Tự động, không cần gọi tay.                                         |
| `writing-skills`                 | Viết/kiểm tra skill mới trước khi triển khai.                                                                                                                                | Khi tự viết thêm skill cho project.                                 |
| `diagnosing-superpowers`         | Phân tích một session superpowers đi sai (làm lặp, bỏ qua plan, skill không kích hoạt, tốn thời gian/chi phí) và soạn bug report cho maintainer. Mới từ v6.4.1 (2026-09-19). | Session chạy chậm, tốn kém hoặc skill không kích hoạt như mong đợi. |

> Lưu ý: bộ này **trùng chức năng** với `tdd`, `prototype`, `diagnosing-bugs`, `resolving-merge-conflicts` (mattpocock-skills) đã có sẵn — dùng bộ nào quen tay hơn, không cần chạy cả hai.

---

## Repo 2/5 — `anthropics/skills` (19 skill): công cụ & tài liệu chính thức Anthropic

| Skill                   | Chức năng                                                                                                                                       | Dùng tốt nhất khi                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `doc-coauthoring`       | Quy trình 3 giai đoạn: thu thập ngữ cảnh → xây dựng cấu trúc → **Reader Testing** (cho một phiên Claude mới đọc thử để tìm chỗ thiếu/khó hiểu). | Viết tài liệu hướng dẫn dev, spec, proposal — đúng nhu cầu README/hướng dẫn API mẫu. |
| `frontend-design`       | Định hướng thẩm mỹ, typography, tránh giao diện "mẫu có sẵn" khi build UI mới.                                                                  | Khám phá hướng thiết kế cho trang/màn hình mới.                                      |
| `webapp-testing`        | Test web app local bằng Playwright: chụp màn hình, xem console log.                                                                             | Xác minh frontend hoạt động đúng bằng trình duyệt thật.                              |
| `web-artifacts-builder` | Xây artifact HTML nhiều component phức tạp (React, Tailwind, shadcn/ui).                                                                        | Artifact cần state management/routing — không dùng cho artifact 1 file đơn giản.     |
| `docx`                  | Tạo/đọc/sửa file Word (.docx/.dotx): TOC, heading, tracked changes.                                                                             | Deliverable yêu cầu là file Word cụ thể.                                             |
| `pdf`                   | Đọc/tạo/gộp/tách/OCR file PDF.                                                                                                                  | Thao tác trực tiếp với file .pdf.                                                    |
| `pptx`                  | Tạo/sửa slide deck (.pptx/.potx), template, speaker notes.                                                                                      | Deliverable là bài thuyết trình.                                                     |
| `xlsx`                  | Tạo/sửa spreadsheet (.xlsx/.csv/.tsv), công thức, làm sạch dữ liệu bẩn.                                                                         | Deliverable chính là file spreadsheet.                                               |
| `theme-factory`         | Áp 10 theme màu/font có sẵn (hoặc tạo theme mới) cho artifact/slide/doc.                                                                        | Cần phong cách nhất quán nhanh cho một artifact.                                     |
| `brand-guidelines`      | Áp màu/typography thương hiệu Anthropic chính thức.                                                                                             | Chỉ dùng khi nội dung thực sự cần bộ nhận diện Anthropic.                            |
| `canvas-design`         | Tạo tác phẩm thị giác gốc (.png/.pdf) — poster, art tĩnh.                                                                                       | Cần poster/hình nghệ thuật gốc, không sao chép tác phẩm có sẵn.                      |
| `algorithmic-art`       | Generative/algorithmic art bằng p5.js (flow field, particle system, random có seed).                                                            | Yêu cầu "art bằng code", không sao chép tác giả khác.                                |
| `slack-gif-creator`     | Tạo GIF động tối ưu cho Slack.                                                                                                                  | Yêu cầu cụ thể "làm GIF cho Slack".                                                  |
| `internal-comms`        | Viết báo cáo nội bộ (status report, cập nhật lãnh đạo, FAQ, incident report) theo format công ty quen dùng.                                     | Cần viết thông báo/báo cáo nội bộ, không phải tài liệu kỹ thuật cho dev ngoài.       |
| `mcp-builder`           | Hướng dẫn xây MCP server chất lượng cao (Python FastMCP / Node MCP SDK).                                                                        | Tự viết MCP server tích hợp API ngoài.                                               |
| `skill-creator`         | Tạo/sửa/đo hiệu năng skill khác, tối ưu description để trigger đúng.                                                                            | Tự viết skill mới cho Claude Code.                                                   |
| `academy-guide`         | Gợi ý khoá học/tutorial phù hợp từ Claude Academy khi user hỏi cách dùng Claude.                                                                | Câu hỏi kiểu "làm sao để dùng tính năng X của Claude".                               |
| `claude-api`            | Tra cứu model id, giá, tham số, streaming, tool use, MCP, caching của Claude API.                                                               | Code tích hợp Anthropic SDK/API.                                                     |
| `discernment-nudge`     | Tự thêm 2-3 câu hỏi gợi mở sau khi đưa ra khuyến nghị/estimate/phân tích quan trọng.                                                            | Chạy tự động sau các câu trả lời có tính chất tư vấn/kết luận.                       |

---

## Repo 3/5 — `wondelai/skills` (66 skill): khung tư duy sản phẩm, UX, kinh doanh, kiến trúc

Repo lớn nhất, chia theo 6 nhóm con để dễ tra cứu.

### 3a. Kiến trúc & chất lượng code (13 skill)

| Skill                        | Chức năng                                                                                                                                                                                                | Dùng tốt nhất khi                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `clean-architecture`         | Dependency Rule: code phụ thuộc hướng vào trong (framework → use case → entity), ports & adapters.                                                                                                       | Quyết định business logic nằm ở layer nào, tách khỏi DB/framework.                                    |
| `clean-code`                 | Đặt tên, hàm ngắn, xử lý lỗi sạch, SRP.                                                                                                                                                                  | Review PR về khả năng đọc, dọn hàm lộn xộn.                                                           |
| `domain-driven-design`       | Bounded context, aggregate, ubiquitous language, anti-corruption layer.                                                                                                                                  | Tách monolith thành service, code không khớp với nghiệp vụ.                                           |
| `software-design-philosophy` | Deep module vs shallow module, information hiding, complexity budget (John Ousterhout).                                                                                                                  | Đánh giá một abstraction/API có "đáng" hay đang over-engineer.                                        |
| `refactoring-patterns`       | Các phép refactor có tên (extract method, replace conditional…) không đổi hành vi.                                                                                                                       | Dọn code smell cụ thể, chuẩn bị code cho tính năng mới.                                               |
| `working-with-legacy-code`   | Kỹ thuật an toàn khi sửa code không có test (seam, characterization test, sprout/wrap).                                                                                                                  | Codebase cũ không test, sợ đụng vào.                                                                  |
| `pragmatic-programmer`       | DRY, orthogonality, tracer bullet, design by contract, ước lượng, build-vs-buy.                                                                                                                          | Quyết định kiến trúc có thể đảo ngược hay không, ước lượng công việc.                                 |
| `system-design`              | Thiết kế hệ thống phân tán: load balancing, cache, queue, ước lượng capacity.                                                                                                                            | Thiết kế cho triệu người dùng, phỏng vấn system design.                                               |
| `ddia-systems`               | Chọn/đánh giá datastore, replication, partitioning, consistency (Kleppmann).                                                                                                                             | Chọn SQL/NoSQL, debug lag replication, thiết kế data pipeline.                                        |
| `release-it`                 | Circuit breaker, bulkhead, retry, health check, capacity planning, zero-downtime deploy.                                                                                                                 | Service hay crash, cần chống cascading failure.                                                       |
| `team-topologies`            | 4 loại team, 3 interaction mode, Conway's law ngược.                                                                                                                                                     | Tổ chức lại team kỹ thuật, tách monolith và quyết định ai sở hữu service nào.                         |
| `technical-documentation`    | Audit/viết/sửa docs theo Google Developer Documentation Style Guide: giọng văn, heading, procedure, code sample, wordlist.                                                                               | Review README, viết getting-started, API reference, changelog, migration guide.                       |
| `harness-audit`              | Chấm harness của agent AI theo 6 trạm (Intent, Harness, Loop, Graph, Verification, Release) và Autonomy Ladder 0–5. Có thể chạy CLI `npx @wondelai/harness-audit`. Mới từ 2026-11-21 (commit `15c25e2`). | Rà `AGENTS.md`/`CLAUDE.md`, hook, MCP, CI và test oracle của repo trước khi giao thêm việc cho agent. |

### 3b. Thiết kế UI/UX (11 skill)

| Skill                      | Chức năng                                                                                                 | Dùng tốt nhất khi                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `refactoring-ui`           | Audit & sửa visual hierarchy, spacing, màu sắc, độ sâu; quy trình grayscale-first, thang giá trị cố định. | Sửa UI đã có nhưng "trông amateur", cần polish trước khi launch.     |
| `ux-heuristics`            | Đánh giá usability theo 10 heuristics của Nielsen + luật Krug, phát hiện dark pattern.                    | Audit form, navigation, information architecture.                    |
| `design-everyday-things`   | Nguyên lý affordance, signifier, constraint, feedback, mental model (Don Norman).                         | Người dùng "không biết cách dùng", giao diện gây nhầm lẫn.           |
| `microinteractions`        | Thiết kế chi tiết nhỏ: trigger, rule, feedback, loop cho trạng thái nút/loading/toggle.                   | UI "cảm giác chết", cần thêm phản hồi tức thời.                      |
| `web-typography`           | Chọn/pha font, line-height, thang chữ, tối ưu tải web font.                                               | Chọn typeface, sửa văn bản khó đọc.                                  |
| `top-design`               | Thiết kế trải nghiệm web đẳng cấp Awwwards: scroll animation, parallax, typography kịch tính.             | Landing page/portfolio cần gây ấn tượng mạnh, không phải app nội bộ. |
| `steve-jobs-design-review` | Review sản phẩm/tính năng theo tiêu chuẩn tối giản, tập trung, "insanely great".                          | Cắt scope, quyết định tính năng nào nên bỏ trước khi ship.           |
| `ios-hig-design`           | Thiết kế native iOS theo Apple HIG (SwiftUI/UIKit, safe area, SF Symbols).                                | Build app iOS, cần "feel native".                                    |
| `high-perf-browser`        | Tối ưu hiệu năng web: HTTP/2-3, resource hints, critical rendering path, Core Web Vitals.                 | Site chậm, cần tối ưu TTFB/bundle size.                              |
| `design-sprint`            | Quy trình 5 ngày prototype + test với user thật.                                                          | Đội đang tranh cãi về quyết định rủi ro cao, cần de-risk nhanh.      |
| `lean-ux`                  | Thiết kế theo giả thuyết, sketch nhóm, thử nghiệm nhanh thay vì tài liệu nặng.                            | Giảm overhead tài liệu thiết kế, thúc đẩy cross-functional design.   |

### 3c. Chiến lược sản phẩm, khởi nghiệp & vận hành (19 skill)

| Skill                        | Chức năng                                                                                    | Dùng tốt nhất khi                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `jobs-to-be-done`            | Phân tích "job" khách hàng thuê sản phẩm để làm.                                             | Hiểu vì sao khách chọn đối thủ, định hình lại value proposition.               |
| `mom-test`                   | Phỏng vấn khách hàng không dẫn dắt.                                                          | Chuẩn bị câu hỏi phỏng vấn, tránh false-positive từ lời khen xã giao.          |
| `lean-startup`               | MVP, Build-Measure-Learn, quyết định pivot/persevere.                                        | Kiểm định ý tưởng rẻ nhất có thể trước khi build full.                         |
| `good-strategy-bad-strategy` | Kernel chiến lược: chẩn đoán − chính sách chủ đạo − hành động nhất quán (Rumelt).            | Audit chiến lược/pitch deck bị sáo rỗng, biến goal-list thành chiến lược thật. |
| `blue-ocean-strategy`        | Tạo thị trường không cạnh tranh qua ERRC framework.                                          | Thị trường quá đông đối thủ, cần khác biệt hoá.                                |
| `crossing-the-chasm`         | Chiến lược go-to-market từ early adopter sang mainstream.                                    | Tăng trưởng chững lại sau nhóm khách hàng đầu tiên.                            |
| `obviously-awesome`          | Positioning canvas: alternatives, unique attribute, market category.                         | Prospect không hiểu sản phẩm giải quyết gì.                                    |
| `cold-start-problem`         | 5 giai đoạn network effect cho sản phẩm hai chiều.                                           | Marketplace/mạng xã hội chưa có ai dùng (chicken-and-egg).                     |
| `hundred-million-offers`     | Value Equation, bonus stacking, guarantee, khan hiếm có đạo đức.                             | Khách nói "quá đắt", cần đóng gói offer hấp dẫn hơn.                           |
| `monetizing-innovation`      | Định giá theo willingness-to-pay đã kiểm chứng, packaging good-better-best.                  | Nghi ngờ đang định giá sai, thiết kế pricing page.                             |
| `predictable-revenue`        | Xây outbound sales machine (SDR/AE/CSM), Cold Calling 2.0.                                   | Xây team sales B2B từ đầu, cần lấp pipeline.                                   |
| `traction-eos`               | Entrepreneurial Operating System: V/TO, quarterly rocks, Level 10 meeting.                   | Công ty đang tăng trưởng nhưng "hỗn loạn", cần meeting cadence.                |
| `high-output-management`     | Đòn bẩy quản lý, 1:1, OKR, task-relevant maturity (Andy Grove).                              | Mới lên quản lý, cần cấu trúc lịch họp/review hiệu suất.                       |
| `drive-motivation`           | Động lực nội tại: Autonomy-Mastery-Purpose.                                                  | Gamification không hiệu quả, đội ngũ mất động lực.                             |
| `negotiation`                | Tactical empathy, calibrated questions, Ackerman method.                                     | Đàm phán lương/hợp đồng/giá, đối tác không nhượng bộ.                          |
| `continuous-discovery`       | Nhịp phỏng vấn khách hàng hàng tuần, Opportunity Solution Tree.                              | Team build liên tục nhưng không ai dùng, cần nối discovery với roadmap.        |
| `inspired-product`           | Team sản phẩm "empowered" (Marty Cagan), dual-track discovery/delivery.                      | Roadmap chỉ là feature list, cần cấu trúc lại team theo outcome.               |
| `lean-analytics`             | Chọn/audit chỉ số startup (OMTM, vanity metrics, benchmark theo mô hình kinh doanh).         | Chưa biết nên đo KPI nào, dashboard toàn vanity metric.                        |
| `37signals-way`              | Triết lý sản phẩm gọn nhẹ Basecamp: six-week cycle, appetite thay vì estimate, "build less". | Đội nhỏ, muốn ship nhanh, cắt scope thay vì roadmap dài hạn.                   |

### 3d. Marketing, tăng trưởng, chuyển đổi (7 skill)

| Skill                  | Chức năng                                                  | Dùng tốt nhất khi                                              |
| ---------------------- | ---------------------------------------------------------- | -------------------------------------------------------------- |
| `contagious`           | STEPPS framework tạo viral/word-of-mouth.                  | Thiết kế tính năng dễ chia sẻ, referral program.               |
| `made-to-stick`        | SUCCESs checklist cho thông điệp dễ nhớ.                   | Pitch deck, tagline, giải thích sản phẩm phức tạp cho dễ hiểu. |
| `storybrand-messaging` | Đặt khách hàng làm "hero" trong narrative brand.           | Sửa copy trang chủ, email nurture, thông điệp thiếu nhất quán. |
| `one-page-marketing`   | Kế hoạch marketing full-funnel từ stranger → raving fan.   | Chưa biết bắt đầu marketing từ đâu.                            |
| `cro-methodology`      | Audit landing page, thiết kế A/B test dựa trên bằng chứng. | Landing page không convert, cần giả thuyết test cụ thể.        |
| `influence-psychology` | 7 nguyên tắc thuyết phục có đạo đức (Cialdini).            | Copy chưa thuyết phục, cần social proof/urgency đúng mực.      |
| `scorecard-marketing`  | Quiz/scorecard funnel để lead-gen 30-50% conversion.       | Cần lead magnet dạng self-assessment/calculator.               |

### 3e. Retention & hành vi người dùng (2 skill)

| Skill               | Chức năng                                                                 | Dùng tốt nhất khi                                       |
| ------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| `hooked-ux`         | Hook Model: Trigger-Action-Reward-Investment cho thói quen dùng sản phẩm. | User không quay lại, cần vòng lặp engagement.           |
| `improve-retention` | Behavior design B=MAP, activation, cohort retention.                      | User đăng ký rồi biến mất, cần giảm friction kích hoạt. |

### 3f. "Guided journey" — meta-skill điều phối nhiều skill khác (14 skill)

Nhóm này **không làm việc trực tiếp** mà chạy tuần tự nhiều skill ở mục 3a-3e, hỏi người dùng ở mỗi bước và ghi kết quả vào `..` để resume qua nhiều phiên. Chỉ nên gọi khi thực sự muốn một hành trình đầy đủ nhiều giai đoạn — nếu chỉ cần một khung riêng lẻ, gọi thẳng skill con.

| Skill                       | Dùng khi                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `create-business`           | Có ý tưởng, chưa có khách hàng trả tiền — cần validate + định vị + pricing.            |
| `create-app`                | Xây app mới từ đầu, muốn kiến trúc đúng ngay từ MVP.                                   |
| `create-website`            | Xây website/landing page mới từ con số 0.                                              |
| `grow-business`             | Đã có khách hàng trả tiền nhưng doanh thu thất thường, cần growth engine lặp lại được. |
| `grow-app`                  | App có người dùng nhưng bỏ đi, cần vòng lặp activation/retention.                      |
| `grow-website`              | Site đã có traffic nhưng under-convert, cần tăng trưởng có nghiên cứu.                 |
| `improve-business`          | Doanh nghiệp chững lại, cần chẩn đoán chiến lược/vận hành.                             |
| `improve-app`               | App đã ship nhưng "rough", cần polish UX/copy.                                         |
| `improve-website`           | Site đang chạy nhưng hiệu suất kém, cần backlog fix theo bằng chứng.                   |
| `design-code-architecture`  | Thiết kế kiến trúc cho app mới (chỉ phần kiến trúc, không phải toàn bộ sản phẩm).      |
| `architecture-optimization` | Codebase chạy được nhưng chậm dần, cần đo & tối ưu có hệ thống.                        |
| `remove-technical-debt`     | Codebase cũ, to, ai cũng sợ đụng vào.                                                  |
| `improve-code-quality`      | Prototype "vibe-coded" chạy được nhưng không có test, cần production-ready.            |
| `conversion-optimization`   | Một flow cụ thể (signup/checkout/onboarding) đang rò rỉ conversion.                    |

---

## Repo 4/5 — `blader/humanizer` (1 skill)

Từ bản 5.0.0, định dạng viết lại mặc định đã đổi. Upstream ghi rõ skill **chỉ dành cho văn bản tiếng Anh**: không dùng cho tài liệu tiếng Việt.

| Skill       | Chức năng                                                                                                                               | Dùng tốt nhất khi                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `humanizer` | Sửa văn phong nghe "như AI viết" (cấu trúc "not X but Y", câu kết sáo rỗng, liệt kê bộ ba, gạch ngang tràn lan…) mà không đổi nội dung. | Vòng biên tập cuối, sau khi nội dung kỹ thuật đã đúng — không dùng để sửa code/CLI/số liệu/business rules. |

---

## Repo 5/5 — `hardikpandya/stop-slop` (1 skill)

| Skill       | Chức năng                                                                                                                       | Dùng tốt nhất khi                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `stop-slop` | Loại bỏ các "tell" văn phong AI theo rubric 5 tiêu chí (trực tiếp, nhịp điệu, tôn trọng người đọc, tự nhiên, mật độ thông tin). | Rà một bài viết bị dài dòng/nhiều câu thừa — áp dụng có chọn lọc, không máy móc cho văn kỹ thuật cần giải thích từng bước. |

---

## MCP (không phải skill) — `czlonkowski/n8n-mcp`

Đây là **MCP server**, không nằm trong thư mục skills — cấu hình toàn cục qua `claude mcp add --scope user`. Cung cấp cho Claude công cụ tra cứu node/tài liệu n8n, kiểm tra cấu hình workflow, và (khi gắn `N8N_API_URL`/`N8N_API_KEY`) tạo/sửa/chạy thử workflow trên một instance n8n thật. Dùng khi bạn build automation bằng n8n — không cần gọi thủ công, chỉ cần mô tả workflow cần build.

---

## Gợi ý theo tình huống của bạn (Next.js/NestJS + viết tài liệu dev)

- **Viết/soát tài liệu hướng dẫn dev:** `doc-coauthoring` (anthropics — kiểm tra người đọc hiểu được không) + `technical-documentation` (wondelai — chuẩn văn phong Google style) → sau đó `stop-slop` để cắt câu thừa. Chỉ dùng `humanizer` cho tài liệu tiếng Anh.
- **Triển khai API, debug, đảm bảo chất lượng:** `superpowers:brainstorming` → `superpowers:writing-plans` → `superpowers:test-driven-development` → `superpowers:systematic-debugging` (khi có lỗi) → `superpowers:verification-before-completion` trước khi báo "xong". Trong `be-demo`, ưu tiên project skill cùng tên (`systematic-debugging`, `verification-before-completion`, `tdd`…) theo `docs/agents/workflows/claude.md`.
- **Review UI đã có:** `refactoring-ui` + `ux-heuristics` (wondelai).
- **Thiết kế UI mới:** `frontend-design` (anthropics) hoặc `design-sprint`/`lean-ux` (wondelai) nếu cần test với user trước.
- **Kiến trúc NestJS/service boundary:** `clean-architecture` + `domain-driven-design` (wondelai); nếu là codebase cũ thì `working-with-legacy-code` hoặc `remove-technical-debt`.
- **Tự động hoá n8n:** dùng trực tiếp — mô tả workflow cần build, MCP `n8n-mcp` sẽ tự được gọi để tra node/param.

## Ghi chú bảo trì

- Gỡ một skill:
  - Bản copy tĩnh hoặc `humanizer`: xoá thư mục tương ứng trong `C:\Users\SMD415 - ThanhLuong\.claude\skills\`.
  - superpowers: gỡ cả plugin bằng `claude plugin uninstall superpowers@superpowers-marketplace` (không gỡ lẻ từng skill được).
- Gỡ MCP n8n: `claude mcp remove n8n-mcp -s user`.
- Cập nhật skill lên bản mới của repo gốc:
  - Bản copy tĩnh: tải lại repo và ghi đè thư mục skill tương ứng (không tự động cập nhật). Thư mục nguồn: `skills/<tên>` với `anthropics/skills`, `.claude/skills/<tên>` với `wondelai/skills`, thư mục gốc repo với `stop-slop`. Ví dụ: `gh api repos/anthropics/skills/tarball/main > skills.tgz`, giải nén vào một thư mục trống, rồi chép đè `skills/<tên>`.
  - `humanizer`: `git -C "C:\Users\SMD415 - ThanhLuong\.claude\skills\humanizer" pull --ff-only`.
  - superpowers: `claude plugin marketplace update superpowers-marketplace` rồi `claude plugin update superpowers@superpowers-marketplace`, sau đó khởi động lại Claude Code.
- Kiểm tra có gì mới: so commit upstream với cột "Upstream đã đối chiếu" ở đầu tài liệu (`gh api repos/<owner>/<repo>/commits?since=<ngày>`).
