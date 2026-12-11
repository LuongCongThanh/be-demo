# Map quyết định: Áp dụng Claude Agent trong `be-demo`

## Destination

Tạo một lộ trình tối thiểu để áp dụng các kiến thức về Subagents, Agent Skills và AI-native SDLC vào dự án `be-demo`, đồng thời:

- Tối ưu hệ thống agent hiện có thay vì tạo một hệ thống song song.
- Tái sử dụng `CLAUDE.md`, `AGENTS.md`, project skills, hooks, rules và quy trình kiểm chứng hiện tại.
- Chỉ thêm custom subagent khi một tác vụ lặp lại có lợi từ context và tool access riêng.
- Giữ con người là người xác nhận thay đổi, commit và rollout.

Tài liệu này là **file plan**, không phải lệnh thực hiện. Chưa có thay đổi cấu hình, skill, subagent hoặc code trong bước này.

## Notes

- Dự án đã có `CLAUDE.md`, `AGENTS.md`, `.agents/skills/`, `.claude/skills/`, `.claude/rules/`, `.claude/settings.json`, hooks và script đồng bộ cấu hình.
- `AGENTS.md` là nguồn chuẩn cho quy tắc agent; `.agents/skills/` là nguồn canonical của project skills và được mirror sang `.claude/skills/` và `.github/skills/`.
- `docs/supporting/plan/` là nơi theo dõi task và quyết định của repo.
- `CLAUDE.md` chỉ nên là entrypoint ngắn, không lặp lại toàn bộ quy tắc đã có trong `AGENTS.md` và `docs/agents/`.
- Không tạo custom subagent cho tới khi audit xác nhận rằng skill và workflow hiện có không đáp ứng đủ tác vụ cần cô lập.

## Decisions so far

| #   | Câu hỏi                | Đã chốt                                                                                                                                                    |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Mục tiêu áp dụng       | Tăng tính nhất quán và khả năng tự kiểm chứng, không chỉ tăng tốc sinh mã                                                                                  |
| 02  | Chiến lược             | Tối ưu hệ thống hiện có, không xây hệ thống agent mới song song                                                                                            |
| 03  | Artifact chính         | Tái dùng `docs/supporting/plan/`; roadmap này là initiative map                                                                                            |
| 04  | Skills                 | Audit và tái sử dụng skill hiện có trước khi đề xuất skill mới                                                                                             |
| 05  | Subagent               | Đề xuất 3 project-level roles: `implementer`, `spec-reviewer`, `code-quality-reviewer`                                                                     |
| 06  | Phạm vi subagent       | Dùng `.claude/agents/` trong repository                                                                                                                    |
| 07  | Mô hình                | `implementer` dùng `inherit`; hai reviewer dùng Sonnet                                                                                                     |
| 08  | Quyền công cụ          | `implementer`: `Read, Grep, Glob, Edit, Write, Bash`; reviewer: `Read, Grep, Glob, Bash`                                                                   |
| 09  | Quyền sửa của reviewer | Reviewer chỉ báo cáo; `implementer` là role duy nhất sửa file                                                                                              |
| 10  | MCP                    | Không cấp MCP tool mặc định; chỉ thêm khi task cụ thể chứng minh cần thiết                                                                                 |
| 11  | Commit                 | Subagent không commit; commit vẫn đi qua workflow repo và xác nhận của người dùng                                                                          |
| 12  | Kích hoạt              | Claude tự kích hoạt subagent theo `description`                                                                                                            |
| 13  | Trình tự review        | `implementer` -> `spec-reviewer` -> sửa -> `code-quality-reviewer` -> sửa                                                                                  |
| 14  | Output contract        | `implementer` trả `summary, changed-files, tests-run, verification-result, blockers`; reviewer trả `verdict, findings, severity, evidence, required-fixes` |
| 15  | Xử lý finding          | Cùng `implementer` của task sửa; reviewer chạy lại                                                                                                         |
| 16  | Verification chuẩn     | `npm run agents:check`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`                                                               |
| 17  | Metric                 | Theo dõi latency, cost, rework, spec gaps, quality findings và verification pass rate                                                                      |

## Planned work

### Phase 1 — Audit hệ thống hiện có

Mục tiêu: xác định phần nào đã đáp ứng tốt và phần nào thực sự thiếu.

Sẽ kiểm tra:

- `CLAUDE.md`, `AGENTS.md`, `docs/agents/execution-workflow.md` và `docs/agents/workflows/claude.md`.
- `.agents/skills/`, `.claude/skills/`, `.github/skills/` và `skills-lock.json`.
- `.claude/settings.json`, hooks và script đồng bộ.
- `.claude/rules/` và các file convention tương ứng.
- `package.json` để xác nhận command kiểm chứng thực tế.
- Các workflow hiện có: `feature`, `implement`, `tdd`, `to-spec`, `code-review`, `subagent-driven-development`.

Kết quả mong muốn:

- Bảng mapping “cần làm -> skill/workflow hiện có -> khoảng trống”.
- Danh sách skill cần tái sử dụng.
- Danh sách điều cần sửa trong entrypoint hoặc convention.
- Quyết định có nên tạo subagent hay không.

### Phase 2 — Thiết kế custom subagents

Chỉ thực hiện khi Phase 1 xác nhận có tác vụ lặp lại cần context hoặc tool access riêng.

Sẽ thiết kế:

- `implementer`
  - Mục tiêu: triển khai một task đã được đặc tả đầy đủ.
  - Preload: `feature`, `tdd`, `implement`.
  - Không commit.
  - Trả output theo contract của implementer.

- `spec-reviewer`
  - Mục tiêu: xác nhận implementation đáp ứng spec, không thêm hoặc thiếu yêu cầu.
  - Preload: `code-review`, `to-spec`.
  - Chỉ đọc và điều tra.
  - Trả output theo contract của reviewer.

- `code-quality-reviewer`
  - Mục tiêu: rà soát correctness, security, maintainability, performance và convention.
  - Preload: `code-review`, `nestjs-best-practices`, `vitest` khi task liên quan.
  - Chỉ đọc và điều tra.
  - Trả output theo contract của reviewer.

Sẽ xác định rõ:

- `name`, `description`, `tools`, `model`, `skills`.
- System prompt cho từng role.
- Trigger wording để Claude tự kích hoạt đúng subagent.
- Quy tắc không commit, không dùng MCP mặc định và không sửa file ở reviewer.

### Phase 3 — Thêm cấu hình subagent theo từng bước

- Tạo `.claude/agents/` nếu chưa tồn tại.
- Thêm từng subagent riêng, không tạo một file tổng hợp.
- Dùng prompt ngắn, cụ thể và có output contract.
- Chạy `npm run agents:check` sau mỗi thay đổi cấu hình.
- Không sửa mirror hoặc native configuration ngoài phạm vi được xác nhận.

### Phase 4 — Pilot một tác vụ nhỏ

- Chọn một task có spec rõ, phạm vi nhỏ và không cần thay đổi schema hoặc production.
- Chạy theo chuỗi `implementer -> spec-reviewer -> quality-reviewer`.
- Ghi lại:
  - Latency.
  - Cost.
  - Số lần rework.
  - Spec gaps.
  - Quality findings.
  - Verification pass rate.
  - False delegation rate.

Chỉ giữ subagent nếu pilot chứng minh giá trị và không làm tăng rủi ro hoặc context.

### Phase 5 — Rollout có kiểm soát

- Chỉ mở rộng sang task có cùng đặc tính sau khi pilot đạt.
- Giữ reviewer read-only.
- Không cấp MCP hoặc quyền commit theo mặc định.
- Dùng `agents:check` để phát hiện drift.
- Chỉ thêm skill mới khi audit xác nhận có quy trình lặp lại chưa được bao phủ.

## Verification plan

Chuỗi kiểm chứng chuẩn:

```bash
npm run agents:check
npm run typecheck
npm run lint
npm run test
npm run build
```

Thêm theo loại thay đổi:

- `npm run test:e2e` khi task chạm API hoặc luồng end-to-end.
- `npm run swagger:check` hoặc `npm run openapi:write` khi task chạm API contract.
- `npm run conventions:check` khi task chạm convention hoặc cấu trúc.
- `npm run agents:test` khi thay đổi skill, hook hoặc synchronization policy.

Không được báo “đã xong” nếu chưa chạy các command phù hợp và đọc kết quả thực tế.

## Proposed child tickets

Các child ticket sau đây là đề xuất; chưa tạo file cho tới khi plan được duyệt:

1. Audit agent configuration và workflow hiện có.
2. Xác định khoảng trống giữa skill/workflow hiện có và task cần cô lập.
3. Thiết kế frontmatter và system prompt cho 3 subagents.
4. Thêm subagents project-level và kiểm tra cấu hình.
5. Pilot một task nhỏ và thu metric.
6. Đánh giá pilot, quyết định giữ, sửa hoặc bỏ subagent.

## Out of scope

- Không sửa code ứng dụng trong bước plan.
- Không thêm hoặc sửa skill trong bước plan.
- Không tạo custom subagent trong bước plan.
- Không thay đổi hook, MCP server hoặc native settings.
- Không commit, push, merge hoặc mở PR.
- Không tự động hóa production hoặc cấp quyền hành động nhạy cảm.

## Completion criteria for this plan

Plan được xem là hoàn tất khi:

- Các quyết định trên đã được chủ dự án xác nhận.
- Các giai đoạn, dependency và kiểm chứng được mô tả đủ rõ để tạo child tickets.
- Không có file cấu hình hoặc code nào bị thay đổi trong bước này.
- Câu hỏi còn mở, nếu có, được ghi rõ thay vì giả định.
