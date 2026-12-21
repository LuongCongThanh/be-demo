# Delivery onboarding — be-demo (nestjs-demo)

|                 |                          |
| --------------- | ------------------------ |
| Ngày            | 2026-12-14               |
| Phiên bản skill | delivering-tickets 0.1.0 |
| Agents          | claude, codex, copilot   |
| Config          | `delivery.config.json`   |

## 1. Kết quả quét

| Nhóm         | Mục                       | Tìm thấy ở                                                                    | Kết luận               | Lý do                                                                                   |
| ------------ | ------------------------- | ----------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------- |
| instructions | Hướng dẫn agent           | `AGENTS.md`, `CLAUDE.md`, `.claude/rules/`, `.github/copilot-instructions.md` | dùng                   | `AGENTS.md` là nguồn chung; `CLAUDE.md` trỏ tới nó                                      |
| instructions | Hook agent                | `.claude/settings.json`, `.claude/hooks/`, `.codex/hooks.json`                | dùng, không đổi        | `.codex/hooks/` chép tay từ `.claude/hooks/` trong cùng commit (ADR 0034)               |
| domain       | Glossary                  | `GLOSSARY.md`                                                                 | dùng                   |                                                                                         |
| domain       | ADR                       | `docs/canonical/adr/`                                                         | dùng                   | Lần quét không nhận ra vì đường dẫn khác mặc định                                       |
| standards    | Quy ước                   | `CONTRIBUTING.md`, `docs/canonical/conventions/`                              | dùng                   |                                                                                         |
| standards    | Tài liệu test             | `docs/canonical/testing/`                                                     | dùng                   |                                                                                         |
| standards    | Test runner               | `vitest.config.ts` (`*.spec.ts`), `vitest.config.e2e.ts` (`*.e2e-spec.ts`)    | dùng                   |                                                                                         |
| standards    | Lint / format / typecheck | `oxlint.json`, `.prettierrc`, `tsconfig.json`                                 | dùng                   | Typecheck sạch lúc onboarding                                                           |
| git          | Hook manager              | `.husky/` (commit-msg, pre-commit, pre-push)                                  | dùng, giữ nguyên       | Xem mục 4                                                                               |
| git          | Commit rules              | `commitlint.config.mjs`                                                       | dùng                   | Conventional Commits và chặn AI attribution                                             |
| git          | PR template               | `.github/pull_request_template.md`                                            | dùng                   |                                                                                         |
| folders      | Ticket                    | `docs/supporting/plan/tasks/{todo,done,wontfix}/`                             | dùng làm nguồn Ticket  | R15: mỗi số Ticket chỉ có đúng một file, nên spec/plan của skill nằm trong `.delivery/` |
| folders      | Retro                     | `docs/supporting/reports/retro/`                                              | dùng                   |                                                                                         |
| folders      | Evidence, gotchas         | —                                                                             | tạo trong `.delivery/` |                                                                                         |
| sources      | API contract              | `docs/openapi/openapi.json`                                                   | chỉ tham khảo          | Repo này sinh contract, không tiêu thụ contract                                         |

## 2. Lệnh và script dự án

| Bước             | Lệnh                                                                                           | Nguồn |
| ---------------- | ---------------------------------------------------------------------------------------------- | ----- |
| lint / lintFiles | `npm run lint` / `npx oxlint -c oxlint.json {files}`                                           | dự án |
| format           | `npm run format`                                                                               | dự án |
| typecheck        | `npm run typecheck`                                                                            | dự án |
| test / testFiles | `npm run test` / `npx vitest run {files}`                                                      | dự án |
| e2e / e2eSpecs   | `npm run test:e2e` / `npx vitest run --config ./vitest.config.e2e.ts {specs}`                  | dự án |
| verify           | `conventions:check`, `lint:boundaries:check`, `swagger:check`, `secrets:check`, `format:check` | dự án |
| verify, khi cần  | `e2e:contract-report`, `prisma:generate`                                                       | dự án |

Chỉ tham khảo (không chạy nếu chưa được phép trong lượt đó): `db:seed`, `db:sync`.

## 3. Capability

| Capability                                                    | Bật?  | Công cụ                            | Lý do                                                                       |
| ------------------------------------------------------------- | ----- | ---------------------------------- | --------------------------------------------------------------------------- |
| related-tests                                                 | có    | `npx vitest related --run {files}` | Vitest hỗ trợ sẵn                                                           |
| boundaries                                                    | có    | `npm run lint:boundaries:check`    | Rule boundary của oxlint; vi phạm làm `npm run lint` đỏ                     |
| scoped-typecheck                                              | không | —                                  | Typecheck sạch, `commands.typecheck` nghiêm hơn                             |
| real-api                                                      | không | —                                  | Backend chạy với PostgreSQL local, không có môi trường dùng chung           |
| api-contract                                                  | không | —                                  | Repo sinh contract; diff do workflow `openapi-version` kiểm                 |
| e2e                                                           | không | —                                  | E2E API là Vitest + supertest (`commands.e2e`), không có Playwright/Cypress |
| i18n, design-assets, a11y, visual, evidence-media, doc-source | không | —                                  | Backend, không có locale, mockup hay tài liệu ngoài                         |

## 4. Hook và guard

| Guard                     | Hook dự án hiện có                                       | Hook skill                      | Quyết định    | Lý do                                                                                                            |
| ------------------------- | -------------------------------------------------------- | ------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------- |
| commit-msg                | commitlint: type-enum, header ≤ 100, `no-ai-attribution` | `commit-msg.mjs`                | giữ của dự án | Format `<KEY>: …` của skill trái Conventional Commits; regex `\bclaude\b` chặn nhầm commit hợp lệ                |
| pre-commit                | `git-policy:test`, lint-staged                           | `pre-commit.mjs`                | giữ của dự án | Repo có 5 `it.skip` hợp lệ; `.env*` đã bị ignore; `secrets:check` chạy ở CI; Vitest CI làm đỏ `.only`            |
| pre-push                  | chặn `main/dev/master`, kiểm tên branch, typecheck       | `pre-push.mjs`                  | giữ của dự án | Skill chặn force push, mà git-flow yêu cầu `--force-with-lease` sau khi rebase                                   |
| Claude Stop / PostToolUse | `check-swagger-completeness`, `after-pr-create`          | `track-edits`, `verify-on-stop` | không cài     | Xung đột với bước RED của TDD và lúc dừng ở gate; phải mirror sang Codex; slice-gate và verify đã chạy lint/test |

`guards.gitHooks: []`.

## 5. Tài liệu và đường dẫn

| Mục đích          | Đường dẫn                                      |
| ----------------- | ---------------------------------------------- |
| State, spec, plan | `.delivery/<key>/`, `.delivery/tickets/<KEY>/` |
| Evidence          | `.delivery/evidence/<KEY>/`                    |
| Gotchas           | `.delivery/gotchas/`                           |
| Retro             | `docs/supporting/reports/retro/`               |
| ADR               | `docs/canonical/adr/`                          |
| Ticket (nguồn)    | `docs/supporting/plan/tasks/`                  |
| Git flow          | `docs/agents/git-flow.md`                      |
| Code review       | `docs/agents/code-review.md`                   |

## 6. Tạo mới hoặc thay đổi

| File                      | Hành động                      | Đã duyệt                                                     |
| ------------------------- | ------------------------------ | ------------------------------------------------------------ |
| `delivery.config.json`    | tạo                            | có                                                           |
| `.delivery/onboarding.md` | tạo                            | có                                                           |
| `.delivery/gotchas/`      | tạo                            | có                                                           |
| `AGENTS.md`               | thêm khối `delivering-tickets` | có (chỉ AGENTS.md; `CLAUDE.md` và Copilot đọc qua AGENTS.md) |
