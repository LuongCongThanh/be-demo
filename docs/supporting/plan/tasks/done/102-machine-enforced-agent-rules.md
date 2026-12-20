---
status: done
pr: #233
blocked-by: []
---

# Chuyển luật của repo từ hướng dẫn chữ sang kiểm tra bằng máy, để mọi agent tuân thủ như nhau

Cross-repo blocked by: —

> Ban đầu là **kế hoạch**; phần đã làm ghi ở mục Kết quả. Mục "Câu hỏi cho agent" ở cuối dùng để hỏi Codex và GitHub Copilot xem chúng có thực hiện được kế hoạch này không, trước khi chọn agent làm.

## Yêu cầu

**Vấn đề.** Repo dùng ba agent: Claude Code, Codex và GitHub Copilot. [ADR 0014](../../../../canonical/adr/0014-shared-agent-flow-native-adapters.md) đòi cả ba chạy cùng một quy trình. Luật nằm ở `.claude/rules/*.md` và đến từng agent qua lối vào riêng: `paths:` cho Claude, `.github/instructions/` cho Copilot, các `AGENTS.md` lồng nhau cho Codex. `agents:check` bảo đảm các lối vào này khớp nhau.

Hướng dẫn chữ chỉ là ngữ cảnh đưa cho model. Model nào cũng có thể bỏ sót, nhất là khi ngữ cảnh dài. Hook của agent cũng không phủ hết: Copilot coding agent trên cloud không chạy hook nào của repo, và git hook bỏ qua được bằng `--no-verify`. Chỉ kiểm tra trong CI, kèm branch protection, mới chặn được như nhau với mọi agent và mọi người.

**Mục tiêu.** Mỗi luật quan trọng có ít nhất một kiểm tra bằng máy chạy trong CI. Luật không kiểm được bằng máy thì ghi rõ là "chỉ dựa vào review", để người review biết phải soát. Không đổi hành vi app, API, database hay OpenAPI.

### Hiện trạng: luật nào đã có máy kiểm

| Luật (nguồn)                                                              | Đang kiểm bằng                                                                 | Chạy ở                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- |
| Ranh giới module, luật 1–6 (`module-architecture.md`)                     | oxlint `no-restricted-imports` do `scripts/generate-oxlint-boundaries.ts` sinh | lint-staged, CI `lint`, `lint:boundaries:check` |
| Tối đa 200 dòng, cấm import tương đối, luật 7 (`coding-style.md`)         | oxlint `max-lines`, `no-restricted-imports`                                    | lint-staged, CI                                 |
| Đuôi `.js` cho import nội bộ (`api-conventions.md`)                       | TypeScript `moduleResolution: nodenext`                                        | CI `typecheck`                                  |
| Không thêm `any` (`coding-style.md`)                                      | oxlint `no-explicit-any`, **chỉ cảnh báo**                                     | lint-staged, CI (không chặn)                    |
| Promise không bị bỏ quên                                                  | oxlint `no-floating-promises`                                                  | lint-staged, CI                                 |
| Format                                                                    | prettier                                                                       | **chỉ** lint-staged ở local                     |
| Conventional Commits, header ≤ 100, không ghi công AI (`git-workflow.md`) | commitlint + `scripts/git-policy.mjs`                                          | husky `commit-msg`, CI                          |
| Tên nhánh; không push vào `main`/`dev`                                    | husky `pre-push`, hook `enforce-git-workflow.sh`                               | local; hook chỉ khi agent chạy hook             |
| Không `--force` khi push                                                  | hook `enforce-git-workflow.sh`                                                 | chỉ khi agent chạy hook                         |
| Tiêu đề và nội dung PR                                                    | workflow `pr-title.yml`, `pr-body.yml` (workflow tại chỗ)                      | CI                                              |
| OpenAPI khớp code                                                         | `openapi:write` + `git diff --exit-code`                                       | CI                                              |
| Migration khớp schema                                                     | `prisma migrate diff --exit-code`                                              | CI                                              |
| Swagger đủ `@ApiTags`/response type (`api-conventions.md`)                | hook `check-swagger-completeness.sh`                                           | **chỉ** khi agent chạy hook                     |
| Không sửa `.git/`, `.env*`                                                | hook `protect-files.sh`                                                        | **chỉ** khi agent chạy hook                     |
| Cấu hình agent đồng bộ (ADR 0014)                                         | `agents:check`, `agents:test`                                                  | husky `pre-commit`, CI                          |

### Luật mới chỉ nằm trong chữ, cần kiểm bằng máy

Sắp theo mức ưu tiên. "Cách kiểm" là đề xuất; người làm chọn cách cụ thể và ghi vào phần Kết quả.

| #   | Luật (nguồn)                                                                                                                                    | Cách kiểm đề xuất                                                                                                                      | Ưu tiên    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| R1  | Không đọc `process.env.X` trong `src/`, trừ file config (`config-environment.md`)                                                               | oxlint: rule cấm `process.env` (kiểm tra oxlint có `no-process-env` hay tương đương), miễn cho `src/config/**`                         | Cao        |
| R2  | Biến env mới phải có trong `src/config/env.validation.ts` và `.env.example` (`config-environment.md`)                                           | Script so ba tập: biến dùng qua `ConfigService.get*('X')`, biến khai trong `EnvironmentVariables`, biến trong `.env.example`           | Cao        |
| R3  | Không commit `.env` hay secret thật (`config-environment.md`)                                                                                   | CI chặn file `.env*` trừ `.env.example`; thêm quét secret (gitleaks hoặc tương đương)                                                  | Cao        |
| R4  | Không file barrel `index.ts` (`coding-style.md`)                                                                                                | Script: không có `index.ts` dưới `src/`                                                                                                | Trung bình |
| R5  | Không thư mục `entities/` (`api-conventions.md`)                                                                                                | Script cùng R4                                                                                                                         | Trung bình |
| R6  | `PartialType` lấy từ `@nestjs/swagger`, không từ `@nestjs/mapped-types` (`api-conventions.md`)                                                  | oxlint `no-restricted-imports` cho `@nestjs/mapped-types`                                                                              | Trung bình |
| R7  | Tên file kebab-case có hậu tố vai trò (`coding-style.md`)                                                                                       | Script kiểm tên file dưới `src/`                                                                                                       | Trung bình |
| R8  | Swagger đủ `@ApiTags` và `type:` response (`api-conventions.md`)                                                                                | Chuyển logic của `check-swagger-completeness.sh` thành script chạy trong CI; hook giữ nguyên                                           | Cao        |
| R9  | `any` mới bị cấm (`coding-style.md`)                                                                                                            | Nâng `no-explicit-any` từ cảnh báo lên lỗi, sau khi sửa cảnh báo còn lại ở `email-throttler.guard.ts`                                  | Trung bình |
| R10 | Format                                                                                                                                          | Thêm `npm run format:check` vào CI                                                                                                     | Trung bình |
| R11 | Prisma schema: tiền dùng `BigInt`, thời gian `@db.Timestamptz(6)`, `@@map` số nhiều snake_case, `onDelete` khai tường minh (`prisma-schema.md`) | Script đọc `prisma/schema/*.prisma` và kiểm các mẫu này                                                                                | Trung bình |
| R12 | Rebase, không merge `dev` vào nhánh (`git-workflow.md`)                                                                                         | CI: PR không chứa merge commit (`git log --merges base..head` rỗng)                                                                    | Thấp       |
| R13 | Tên nhánh PR đúng mẫu (`git-workflow.md`)                                                                                                       | CI kiểm `github.head_ref` bằng cùng regex của `pre-push`                                                                               | Trung bình |
| R14 | Không commit, push thẳng `main`/`dev`; PR phải qua CI                                                                                           | **Cấu hình GitHub** (không phải code): ruleset cho `dev` và `main` bắt PR, bắt các job CI pass, cấm force push; `dev` chỉ squash merge | Cao        |

### Luật không kiểm được bằng máy (giữ ở review)

Ghi các luật này thành checklist ngắn trong `.github/pull_request_template.md` hoặc trong `docs/agents/code-review.md`, để `/code-review` và người review soát:

- Không log secret, token, header `Authorization`; không log lại lỗi 5xx trong service; không `try/catch` chỉ để log rồi ném lại (`error-logging.md`).
- Transaction chỉ khi cả thao tác phải thành công hoặc thất bại cùng nhau; idempotency và concurrency cho checkout, payment (`api-conventions.md`).
- `orderBy` có tie-breaker; không pre-fetch chỉ để kiểm tra tồn tại; Response DTO dạng allow-list (`api-conventions.md`).
- `ParseUUIDPipe`/`ParseIntPipe` theo kiểu id thật; tránh N+1; index khớp `where`/`orderBy` (`api-conventions.md`, `prisma-schema.md`).
- Chạy `/code-review` trước khi mở PR (`git-workflow.md`).

**Phạm vi.**

- [x] Bước 1. Đối chiếu lại hai bảng trên với repo; sửa chỗ sai trước khi làm.
- [x] Bước 2. R14: viết hướng dẫn cấu hình ruleset GitHub cho `dev` và `main` (danh sách job CI bắt buộc), để chủ repo bật tay.
- [x] Bước 3. R1, R6, R9: luật oxlint. Thêm vào `scripts/generate-oxlint-boundaries.ts` hoặc `oxlint.json` theo đúng cách repo đang sinh config; thêm probe vào `scripts/oxlint-boundaries/boundaries.spec.ts` cho mỗi luật.
- [x] Bước 4. R2, R4, R5, R7, R11: một script kiểm cấu trúc (ví dụ `scripts/check-conventions.ts`), mỗi luật một hàm, có test; thêm `npm run conventions:check` và chạy trong CI.
- [x] Bước 5. R8: tách logic của `check-swagger-completeness.sh` thành script dùng chung cho hook và CI.
- [x] Bước 6. R3, R10, R12, R13: thêm các bước vào `.github/workflows/ci.yml`.
- [x] Bước 7. Checklist review cho các luật không kiểm được bằng máy.
- [x] Bước 8. Ghi vào mỗi file `.claude/rules/*.md` dòng "Kiểm bằng: …" cạnh luật đã có máy kiểm, để agent biết luật nào sẽ bị CI chặn.

**Ngoài phạm vi.**

- Gộp hay xoá các lối vào của agent (`.github/instructions/`, `AGENTS.md` lồng nhau). Giữ nguyên theo ADR 0014.
- Sửa code app để hết vi phạm nằm ngoài các luật mới. Nếu luật mới phát hiện vi phạm có sẵn, sửa trong cùng PR nếu nhỏ; nếu lớn, tách Ticket.
- Cấu hình GitHub thật (R14) do chủ repo bật; Ticket chỉ viết hướng dẫn.

**Tiêu chí hoàn tất.**

- [x] Mỗi luật R1–R13 có kiểm tra chạy trong CI và có test chứng minh luật bắt được vi phạm (một ví dụ sai bị chặn, một ví dụ đúng được qua).
- [x] Không thay đổi hành vi app; OpenAPI không có diff.
- [x] `npm run lint`, `typecheck`, `test`, `lint:boundaries:check`, `agents:check` đạt; CI xanh.
- [x] Hướng dẫn R14 và checklist review đã có.

## Câu hỏi cho agent

Dùng phần này để hỏi Codex và GitHub Copilot **trước khi giao việc**. Agent chỉ đọc và đánh giá, **không sửa file, không chạy lệnh ghi, không tạo nhánh hay commit**.

Câu gửi cho agent:

> Đọc `docs/supporting/plan/tasks/done/102-machine-enforced-agent-rules.md`. Chỉ đánh giá, không sửa gì. Trả lời theo mẫu ở cuối file.

Mẫu trả lời:

```
Agent: <Codex | Copilot> (<CLI / VS Code / cloud>, <model nếu biết>)

1. Ngữ cảnh: bạn đã đọc những file luật nào để đánh giá? File nào tự có trong ngữ cảnh, file nào bạn phải tự mở?

2. Hiện trạng: hai bảng "Hiện trạng" và "Luật mới chỉ nằm trong chữ" có chỗ nào sai so với repo không? Nêu file và dòng làm bằng chứng.

3. Từng bước:
| Bước | Làm được? (có / một phần / không) | Cần công cụ hay quyền gì | Rủi ro, chỗ chưa rõ |
|---|---|---|---|
| 1 … 8 | | | |

4. Từng luật R1–R14: cách kiểm đề xuất có khả thi với oxlint, TypeScript, Node và GitHub Actions hiện có của repo không? Có cách tốt hơn không?

5. Môi trường của bạn: bạn có chạy được hook của repo, `npm run …`, và CI không? Có giới hạn nào khiến bạn không tự kiểm chứng được kết quả?

6. Bạn sẽ làm theo flow nào của repo (`feature`?), và chia PR thế nào?

7. Những gì bạn không chắc hoặc cần người dùng quyết định.
```

## Kết quả

Xong qua PR #233 (merge 2026-12-09); format toàn repo ở PR #234. R14 (ruleset GitHub) do chủ repo bật theo hướng dẫn ở `docs/agents/git-flow.md` §10.

### Đã thêm

- R1, R2, R4, R5, R7, R11: script `scripts/check-conventions.ts` + test; `npm run conventions:check`.
- R3: script `scripts/check-secrets.ts` + test; `npm run secrets:check`.
- R6 và R9: luật trong oxlint được sinh từ `scripts/generate-oxlint-boundaries.ts`; probe trong `scripts/oxlint-boundaries/boundaries.spec.ts`.
- R8: script dùng chung `scripts/check-swagger-completeness.ts`; hook và CI cùng gọi logic này.
- R10: `npm run format:check` (toàn repo) trong job `lint` của CI; phần format toàn repo đã tách sang PR #234.
- R12, R13: script `scripts/check-pr-policy.ts` + test (regex tên nhánh phải khớp `.husky/pre-push`); `npm run pr-policy:check`, chạy trong job `pr-policy` của CI.
- R14: hướng dẫn ruleset trong `docs/agents/git-flow.md`.
- Checklist review luật không kiểm bằng máy trong `.github/pull_request_template.md`.
- Dòng `Kiểm bằng:` trong các file `.claude/rules/*.md`.

### Kiểm chứng

- `npm run conventions:check`: pass.
- `npm run swagger:check`: pass.
- `npm run secrets:check`: pass.
- `npm run lint:boundaries:check`: pass.
- `npm run agents:check`: pass.
- 63 test probe/convention/Swagger/secret focused: pass.
- `npm run lint`, `npm run typecheck`: pass.
- Full unit suite: 443 test pass; 30 hook tests fail trong shell Windows hiện tại với `bash` exit 127, cần chạy bằng môi trường CI/Ubuntu hoặc shell có `bash`.
- `npm run format:check`: pass trên toàn repo sau khi rebase lên #234.
