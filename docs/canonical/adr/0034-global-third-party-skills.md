---
status: accepted
date: 2026-12-21
implementation: done
supersedes: [0014]
superseded-by: []
---

# Skill bên thứ ba cài toàn cục; repo chỉ giữ overlay delivering-tickets-be-demo

## Bối cảnh

ADR 0014 vendor mọi skill vào `.agents/skills/`, chép y hệt sang `.github/skills/` và `.claude/skills/`, khoá phiên bản trong `skills-lock.json`, viết hai quy trình `feature`/`ship` ở `docs/agents/flows/` và dùng `agents:sync`/`agents:check`/`agents:test` (663 dòng script, 468 dòng test) để giữ các bản chép khớp nhau. Repo mang 26 skill × 3 bản chép, trong khi chỉ một skill là của be-demo. Từ khi giao Ticket bằng `delivering-tickets` (spec, plan, code, verify, review, ship), `feature` và `ship` lặp lại đúng các bước đó.

## Quyết định

- Repo chỉ giữ một skill: `delivering-tickets-be-demo`, ở `.agents/skills/` (Codex, Copilot) và chép tay sang `.claude/skills/` (Claude Code) trong cùng commit. Không còn `.github/skills/`.
- Mọi skill bên thứ ba cài **toàn cục** trên từng máy bằng `npx skills add … -g -a claude-code codex github-copilot`. Danh sách duy nhất, kèm nguồn và lệnh cài, là `docs/agents/global-skills.md`; agent thiếu skill thì cài từ đó. `skills-lock.json` bị bỏ: skill không còn được khoá phiên bản.
- Bỏ `feature` và `ship` cùng `docs/agents/flows/`. Việc có Ticket đi qua `delivering-tickets-be-demo`; việc nhỏ không Ticket theo `docs/agents/execution-workflow.md`. Hai bước của `ship` mà base chưa có (`gh auth status`, `gh pr checks --watch`) chuyển vào overlay.
- Bỏ hẳn `scripts/sync-agent-configs.mjs`, các lệnh `agents:*`, `hook-parity.spec.ts`, bước `agents:check` ở pre-commit và CI. `.codex/hooks/` chép tay từ `.claude/hooks/`. Job CI `agent-config` giữ tên (check bắt buộc) và chạy `test:scripts`.

## Các phương án đã cân nhắc

- **Giữ ADR 0014.** Mọi máy, CI và phiên cloud có cùng bộ skill đã khoá, nhưng mỗi lần cập nhật skill là một PR đụng ba thư mục, và bộ kiểm tra mirror tốn công giữ hơn phần nó bảo vệ.
- **Chỉ bỏ cổng `agents:check`, giữ `agents:sync`.** Vẫn chép mirror bằng một lệnh; bị loại vì repo chỉ còn một skill và một thư mục hook để chép.
- **Giữ `feature`/`ship` làm tài liệu quy trình.** Bị loại: chúng trùng các phase của `delivering-tickets`, hai quy trình cho cùng một việc dễ chạy lệch nhau.

## Hệ quả

- Mỗi máy (kể cả phiên agent trên cloud) phải tự cài skill theo `docs/agents/global-skills.md`; thiếu skill thì agent làm theo bước tương đương và không được nói là skill đã chạy.
- Skill không khoá phiên bản: `npx skills update -g` có thể đổi hành vi một bước mà repo không thấy trong diff.
- Plugin có thể mang bản cùng tên có tiền tố (`superpowers:…`, `agentic-awesome-skills:…`); quy tắc trong `global-skills.md` chọn bản không tiền tố.
- Không còn gì tự phát hiện việc hai bản overlay, `.claude/hooks/` và `.codex/hooks/`, hay tên MCP server ở `.mcp.json`, `.codex/config.toml`, `.vscode/mcp.json` lệch nhau; người sửa giữ chúng khớp nhau trong cùng commit.
- Phần của ADR 0014 về cấu hình riêng cho từng agent (Copilot dùng hook của `.claude/settings.json`, không có `.github/hooks/`, không có `.claude/commands/`) vẫn giữ nguyên, nay ghi ở `AGENTS.md`.
