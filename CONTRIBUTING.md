# Git Workflow

Git flow của repo: [docs/agents/git-flow.md](docs/agents/git-flow.md). Branch, tên branch, commit, AI attribution, Pull Request, merge, release, hotfix, hook và bảo vệ branch đều ở đó.

Hook trong `.husky/`, `commitlint.config.mjs`, `scripts/git-policy.mjs`, `scripts/git-policy.test.mjs`, `scripts/check-pr-body.sh`, `.github/pull_request_template.md`, `pr-title.yml` và `pr-body.yml` nằm ngay trong repo này và sửa tại đây.

Phần dưới chỉ ghi những gì riêng của Backend.

## Hook

`pre-commit` chạy `git-policy:test` và `lint-staged`. `pre-push` chạy `typecheck`. Hook gọi thẳng `node <script>` thay cho `npm run` và `npx` để nhanh hơn; khi đổi lệnh trong `package.json`, sửa cả `.husky/`. Node theo `.nvmrc` (`nvm use`).

## Xuống dòng

`.gitattributes` giữ LF trong Git và trong bản checkout trên mọi hệ điều hành, để Prettier và `lint:boundaries:check` cho cùng kết quả trên Windows và CI. Bản clone cũ trên Windows còn file CRLF: commit hoặc stash hết thay đổi, rồi chạy một lần `git rm -rq --cached . && git reset --hard`.

## CI (`.github/workflows/`)

- `ci.yml` — chạy trên mọi PR và push vào `dev`/`main`; với PR, job `changes` tắt các job không liên quan tới file thay đổi ([git flow](docs/agents/git-flow.md) mục 9): kiểm tra agent config, commit-message policy, lint, typecheck, unit test + coverage, e2e trên Postgres và Redis, schema/migration drift, báo cáo operation chưa có e2e (`npm run e2e:contract-report`, ở step summary), OpenAPI contract, `contract-guard` (PR nâng dependency không được đổi contract, xem `docs/agents/dependency-contract-change.md`), Markdown link, build và Docker build.
- `pr-title.yml`, `pr-body.yml` — kiểm tiêu đề và body PR, workflow tại chỗ; xem [git flow](docs/agents/git-flow.md) mục 6.
- `publish-image.yml` — sau khi `ci.yml` xanh cho một push vào `dev` (hoặc chạy tay bằng `workflow_dispatch`), build `Dockerfile` và đẩy `ghcr.io/luongcongthanh/fashion-backend:{dev,sha-<7 ký tự>}`, cùng stage `build` thành `ghcr.io/luongcongthanh/fashion-backend-tools:{dev,sha-<7 ký tự>}` (máy demo dùng để chạy `prisma migrate deploy` trước khi đổi image).
- `openapi-version.yml` — khi `docs/openapi/openapi.json` thay đổi trên `dev`, tự gắn tag `openapi-vX.Y.Z` rồi gọi `openapi-release.yml` để phát hành. `scripts/next-contract-version.sh` chọn số: thay đổi breaking (theo `oasdiff`) tăng minor, thay đổi khác tăng patch. **Không gắn tag `openapi-v*` bằng tay sau khi merge**; chỉ dùng `workflow_dispatch` của `openapi-release.yml` để phát hành lại một tag có sẵn.
- Dependabot (`.github/dependabot.yml`) — mở PR cập nhật `npm`, GitHub Actions, `Dockerfile`, Docker Compose vào `dev` hằng tuần. `pr-body.yml` bỏ qua PR do `dependabot[bot]` tạo. `commitlint` bỏ qua commit Dependabot (header `chore|ci(deps…): bump` kèm trailer `Signed-off-by: dependabot[bot]`, xem `isDependabotCommit` trong `scripts/git-policy.mjs`), kể cả sau khi squash-merge; khi sửa message squash, giữ nguyên header và trailer đó.

Template: `.github/pull_request_template.md`. Task theo dõi ở `docs/supporting/plan/`.

## Check bắt buộc trên `main` và `dev`

Branch protection không được kiểm chứng từ file trong repository. Trong GitHub settings, xác nhận `main`/`dev` yêu cầu Pull Request, block force push và require các check thích hợp từ `ci.yml`, `pr-title.yml`, `pr-body.yml` (bao gồm `agent-config`, `pr-policy`, `commit-message-policy`, `lint`, `typecheck`, `unit-test`, `e2e-test`, `openapi-contract`, `contract-guard`, `docs-links`, `build`, `conventional-title`, `template-sections`).

Hook local có thể bị bỏ qua bằng `--no-verify`; branch protection là lớp chặn phía remote nếu đã bật.

---

## Branch `master` (legacy)

`master` là branch legacy, được giữ lại để tránh phá vỡ CI/CD pipeline cũ, external integration, link/automation cũ, và historical reference. **Không dùng `master` cho development mới.**

Branch trunk là `main`; xác nhận default branch và branch protection trực tiếp trong GitHub settings.
