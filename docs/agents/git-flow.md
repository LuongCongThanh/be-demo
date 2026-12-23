# Git flow

Quy trình Git của repo này (repo độc lập, [ADR 0028](../canonical/adr/0028-standalone-repository.md)). Hook, commitlint, policy và PR template nằm ngay trong repo (`.husky/`, `scripts/`, `.github/`). `CONTRIBUTING.md` chỉ thêm lệnh và job CI riêng.

## 1. Branch

```text
feature/* ─┐
fix/*     ─┼──────> dev ───────> main ──> tag vX.Y.Z
chore/*   ─┤                       ▲
docs/*    ─┘                       │
                               hotfix/*
```

- **`main`**: production, luôn ổn định. Chỉ nhận PR từ `dev` (release) hoặc `hotfix/*`. Trở thành default branch trên GitHub sau lần release đầu tiên.
- **`dev`**: nhánh tích hợp, tồn tại lâu dài. Chỉ nhận PR. Là default branch trên GitHub cho tới lần release đầu tiên, vì GitHub chạy workflow hẹn giờ và `workflow_dispatch` từ default branch.
- **`feature/*`, `fix/*`, `chore/*`, `docs/*`**: tạo từ `dev`, merge về `dev`.
- **`hotfix/*`**: tạo từ `main` cho lỗi production khẩn cấp; merge vào `main` rồi đồng bộ về `dev` (merge `main` vào `dev` hoặc cherry-pick). Chỉ dùng khi đã có production thật; lỗi thường dùng `fix/*`.
- Không commit hay push thẳng vào `main`, `dev`, `master`.

## 2. Tên branch

`<prefix>/<kebab-case>`: tiếng Anh, chữ thường, không dấu. Prefix là `feature`, `fix`, `chore`, `docs` hoặc `hotfix`; hook `pre-push` kiểm. Khi có Ticket, đặt số Ticket ở đầu slug: `feature/51-server-cart`, `docs/52-after-delivery-rules`.

| Loại việc                         | Prefix     | Ghi chú                        |
| --------------------------------- | ---------- | ------------------------------ |
| Tính năng                         | `feature/` | Ticket `kind: ui` hoặc `logic` |
| Sửa lỗi                           | `fix/`     |                                |
| Bảo trì, refactor, cấu hình, test | `chore/`   | Ticket `kind: refactor`        |
| Tài liệu                          | `docs/`    | Ticket `kind: docs`            |
| Lỗi production khẩn cấp           | `hotfix/`  | Tạo từ `main`                  |

Tránh: `feature/UserAuth`, `feature/user_auth`, `fix/bug`, tên gom nhiều việc như `feature/auth-and-payment`.

## 3. Làm việc trên branch

```bash
git switch dev && git pull origin dev
git switch -c feature/51-server-cart
# code, commit theo từng thay đổi logic
git push -u origin feature/51-server-cart
```

Trước khi mở hoặc merge PR, cập nhật theo `dev` mới nhất:

```bash
git fetch origin && git rebase origin/dev
git push --force-with-lease
```

Không dùng `git push --force`.

Khi người dùng bảo commit hoặc push, việc chỉ xong khi branch đã push **và** có PR mở vào `dev` (tạo mới hoặc cập nhật PR đang mở của branch), body qua được kiểm tra ở mục 6. Thay đổi cùng chủ đề đi tiếp vào PR đang mở của branch hiện tại; chỉ tách PR mới khi khác repository, khác Ticket, hoặc mục 4 bắt tách vì hai lý do ngang nhau.

Trước khi commit, agent bắt buộc chạy test và lint của phần vừa sửa (`vitest run <file test>`, `eslint <file>` hoặc lệnh lint theo file của repo); bộ test và lint đầy đủ chạy trên CI. Khi giao Ticket bằng `delivering-tickets-be-demo`, mở PR xong agent theo dõi CI tới khi PR sẵn sàng merge và sửa lỗi do Ticket gây ra (bước _Monitor_ của skill), rồi báo link. Việc khác: mở PR xong, agent báo link kèm một dòng thời gian từng bước (commit, push, tạo PR) rồi dừng, không ngồi chờ CI. Khi người dùng bảo merge, agent mới xem check: xanh thì merge, đỏ thì sửa.

## 4. Commit

Conventional Commits, tiêu đề commit và tiêu đề PR tối đa 90 ký tự (không tính ` (#số PR)`); nhắm ≤ 80 để còn chỗ khi sửa (Ticket 30), mỗi dòng body tối đa 100 ký tự. `commitlint` kiểm commit ở hook `commit-msg` và ở CI; `pr-body` kiểm tiêu đề PR. Phải chừa 10 ký tự vì khi squash GitHub thêm ` (#số PR)` vào tiêu đề PR và `* ` vào tiêu đề từng commit, sau khi mọi check của PR đã xanh; dòng quá 100 ký tự lúc đó làm đỏ `dev` và không sửa được.

Mỗi commit và mỗi PR có đúng một type. Chọn theo thứ tự dưới đây, dừng ở bước đầu tiên khớp:

1. Chỉ hoàn tác một PR hoặc commit trước: `revert`.
2. Lý do chính là vá lỗ hổng, siết quyền, auth hoặc secret: `security`, kể cả khi chỉ đụng CI hay tài liệu.
3. Chỉ đụng một vùng không chạy trong sản phẩm: chỉ tài liệu là `docs`, chỉ test là `test`, chỉ `.github/workflows` là `ci`, chỉ dependency, runtime hoặc Docker là `build`, chỉ định dạng là `style`. Áp dụng cả khi mục đích là sửa lỗi.
4. Đổi code chạy được (sản phẩm hoặc script tooling): `feat`, `fix`, `perf`, `architecture` hoặc `refactor` theo bảng.
5. Còn lại: `chore`.

Khi PR đụng nhiều vùng, chọn theo lý do chính ghi ở mục `Lý do` của body. Hai lý do ngang nhau thì tách PR. Commit của Dependabot giữ type nó tự đặt.

| Type           | Dùng khi                                                                                                      | Không dùng khi                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `feat`         | Thêm hành vi mới mà người dùng của repository hoặc client của API thấy được                                   | Chỉ thêm test hay bộ E2E (`test`); thêm lớp hạ tầng mà hành vi không đổi (`architecture`, `refactor`)      |
| `fix`          | Code chạy được đang làm sai so với spec hoặc ý định, và PR sửa code đó                                        | Lỗi chỉ nằm trong tài liệu, test hoặc workflow (`docs`, `test`, `ci`); khả năng trước đây chưa có (`feat`) |
| `refactor`     | Đổi tên, dời file, tách hàm, xoá code chết trong một module, hành vi giữ nguyên                               | Phải sửa sơ đồ module trong `docs/canonical/architecture` hoặc luật kiểm ranh giới module (`architecture`) |
| `architecture` | Đổi ranh giới module hoặc hướng phụ thuộc: sau khi merge phải sửa sơ đồ module hoặc luật kiểm ranh giới       | Chỉ viết ADR hay tài liệu thiết kế (`docs`); đổi tên bên trong một module (`refactor`)                     |
| `perf`         | Mục tiêu chính là nhanh hơn hoặc nhẹ hơn, body có số đo trước và sau                                          | Tối ưu là tác dụng phụ của việc khác                                                                       |
| `security`     | Vá lỗ hổng, siết quyền, auth, secret, chặn injection                                                          | Bump dependency thường lệ (`build`); thêm tính năng đăng nhập (`feat`)                                     |
| `test`         | Chỉ thêm hoặc sửa test, fixture, stub, bộ E2E, kể cả workflow chỉ phục vụ test                                | Test đi kèm một feat hoặc fix (lấy type của thay đổi đó)                                                   |
| `docs`         | Chỉ đổi tài liệu, ADR, plan, tracker, `AGENTS.md`, hoặc file sinh lại như `plan.md`                           | Có đổi script hay code đi kèm                                                                              |
| `style`        | Chỉ đổi định dạng, khoảng trắng, thứ tự import                                                                | Đổi CSS hay giao diện (`feat`, `fix`)                                                                      |
| `ci`           | Đổi `.github/workflows`, pipeline CI, phiên bản GitHub Actions                                                | Workflow chỉ phục vụ một bộ test mới (`test`); vá lỗ hổng trong workflow (`security`)                      |
| `build`        | Đổi dependency, lockfile, phiên bản Node hay runtime, Dockerfile, compose, bundler, Contract Version được pin | Tool chỉ dùng ở máy dev như mise, mani, mprocs, husky (`chore`); GitHub Actions (`ci`)                     |
| `chore`        | Release, sync hướng dẫn và skill, cấu hình tooling cho dev hay Dependabot, git hooks                          | Khớp bất kỳ type nào ở trên                                                                                |
| `revert`       | Tiêu đề `revert: <tiêu đề cũ>`, body ghi PR hoặc commit bị hoàn tác                                           | Viết lại theo cách khác (type của cách mới)                                                                |

Label GitHub `type:<type>` của PR theo type trong tiêu đề. Label `bug`, `enhancement`, `documentation` chỉ dùng cho Issue.

`scope` không bắt buộc. Commit của Dependabot được bỏ qua.

## 5. Không ghi AI attribution

Commit, tiêu đề PR và PR body không được nhắc tên công cụ AI, model hay agent, và không có trailer `Co-Authored-By`, `Assisted-by`, `Generated by/with` cho chúng. `scripts/git-policy.mjs` chặn ở `commit-msg`, ở CI và ở kiểm tra PR body. Trong tài liệu, viết "agent" thay vì tên công cụ.

## 6. Pull Request

- Feature, fix, chore, docs nhắm vào `dev`; release và hotfix nhắm vào `main`.
- Tiêu đề PR theo Conventional Commits và không chứa tên công cụ AI (`pr-title.yml`), vì squash dùng nó làm commit message.
- Body theo `.github/pull_request_template.md` (`pr-body.yml`). PR `chore`, `docs`, `ci`, `test`, `style`, `build`, `revert` chỉ cần `# Pull Request`, `## 1. Type`, `## 2. Summary` và `## 5. Verification`; các type khác phải đủ các mục `# Pull Request`, `## 1. Type` (tick đúng một ô, trùng type trong tiêu đề), `## 2. Summary`, `## 3. Input / Output` (`### Input`, `### Output`), `## 4. Changes`, `## 5. Verification` (có dòng `- [x] Code review: <kết quả>`). Kiểm ở máy: `BODY="$(cat body.md)" TITLE="<tiêu đề PR>" bash scripts/check-pr-body.sh`. Với agent, hook PreToolUse `check-pr-command.sh` (logic ở `scripts/check-pr-command.mjs`, đăng ký trong `.claude/settings.json` và `.codex/hooks.json`) tự chạy kiểm tra này trước `gh pr create` / `gh pr edit` và chặn lệnh khi body sai, nên body phải nằm trong file và truyền bằng `--body-file <đường dẫn tuyệt đối viết thẳng>`, không dùng biến shell (hook đọc chữ của lệnh, không mở `$VAR`) và không dùng `--fill`.
- Mở PR ở trạng thái ready for review. Chỉ để draft khi người dùng yêu cầu.
- Workflow `PR metadata` áp dụng cho PR do người dùng mở từ nhánh cùng repo, kể cả draft. Khi PR được mở, mở lại, chỉnh sửa hoặc cập nhật nhánh, workflow gán tác giả nếu chưa có assignee và thêm label GitHub `type:<type>` theo tiêu đề. Workflow giữ các label đã gắn, kể cả khi loại trong tiêu đề thay đổi. Tạo các label `type:*` trong từng repository trước khi bật workflow.
- Merge khi không còn conflict, review không còn yêu cầu sửa và mọi check bắt buộc xanh.
- PR chồng nhau (base là branch của một PR khác): merge lần lượt từ PR có base là `dev`. Sau mỗi lần merge, đổi base của PR kế tiếp sang `dev`, rebase phần riêng của nó lên `dev` (`git rebase --onto origin/dev <branch cũ làm base>`), push bằng `--force-with-lease`, chờ check xanh rồi mới merge. Không merge một PR khi PR làm base của nó chưa vào `dev`.
- `pr-title.yml` và `pr-body.yml` là workflow tại chỗ của repo; luật nằm ở `pr-title-check.yml` và `pr-body-check.yml`, gọi dạng reusable để check bắt buộc giữ tên `pr-title / conventional-title` và `pr-body / template-sections`.

## 7. Merge

- **Người dùng duyệt trước khi merge.** CI xanh chưa đủ: agent chỉ chạy `gh pr merge` sau khi người dùng đã xem PR và bảo merge PR đó trong cuộc trò chuyện. Khi CI xanh, agent báo link PR rồi dừng chờ. `.claude/settings.json` đặt `gh pr merge` vào danh sách `ask`; hook PreToolUse `check-pr-command.sh` cũng trả quyết định `ask` cho `gh pr merge` và endpoint merge qua `gh api`, kể cả khi lệnh nằm sau `cd … &&` hay khi settings cục bộ cho phép `gh pr *`. Hai lớp này chỉ hỏi lại khi phiên chạy ở chế độ quyền thường: ở chế độ tự duyệt (auto mode của Claude Code), cả hai không hiện câu hỏi (đã thấy khi merge PR #314 và #315). Khi đó chỉ còn quy tắc ở đầu mục này giữ việc merge, nên agent không chạy `gh pr merge` nếu người dùng chưa bảo merge đúng PR đó.
- Branch → `dev`: **Squash and merge**. Lịch sử `dev` mỗi PR một commit.
- `dev` → `main`: **Create a merge commit**, để giữ mốc release.
- GitHub tự xoá branch sau khi merge.
- Merge xong PR mà người dùng bảo merge thì dọn luôn, không chờ nhắc: `git switch dev && git pull --ff-only`, rồi xoá branch local bằng `git branch -D <branch>` sau khi `gh pr view <N> --json state` trả `MERGED` (squash merge làm `git branch -d` không nhận ra branch đã merge). PR có thư mục mới trong `prisma/migrations/` thì hỏi người dùng trước khi chạy `npm run db:sync` (ghi vào DB dev).
- Dọn xong, xem các PR khác còn mở: `gh pr list --author @me --state open --json number,headRefName,mergeable` (`UNKNOWN` thì đợi vài giây rồi hỏi lại). PR nào `CONFLICTING` thì báo người dùng và đề nghị rebase ngay theo mục 3, khi xung đột còn nhỏ (PR #320 của Ticket 123 để lâu sau khi 81, 83, 122 merge, phải làm lại từ đầu).

## 8. Release

1. `dev` ổn định, CI xanh.
2. Mở PR `dev → main`, tiêu đề `chore(release): vX.Y.Z`, body theo template.
3. Merge bằng merge commit.

   PR từ `dev` của chính repo vào `main` bỏ qua hai bước kiểm: message của từng commit (`commit-message-policy`) và type khớp file thay đổi (`pr-title`). Các commit đó đã được kiểm khi vào `dev`, và `chore(release)` gộp mọi loại thay đổi. PR `hotfix/*` vẫn kiểm đủ. `pr-policy` đỏ trên PR này là bình thường, vì nó từ chối tên branch `dev`; check đó không bắt buộc trên `main`.

4. Gắn tag trên `main` và đẩy lên:

   ```bash
   git switch main && git pull origin main
   git tag -a vX.Y.Z -m "Release vX.Y.Z"
   git push origin vX.Y.Z
   ```

Production chỉ deploy từ `main`. Tag `openapi-vX.Y.Z` là Contract Version (phần dưới), không phải tag release.

### Contract Version

CMS và Storefront là client bên ngoài: mỗi bên pin một Contract Version của API Contract (`docs/openapi/openapi.json`) và sinh kiểu API từ đó.

- `openapi-version.yml` tự gắn tag `openapi-vX.Y.Z` khi `docs/openapi/openapi.json` đổi trên `dev`, rồi gọi `openapi-release.yml` phát hành asset `openapi.json` của tag đó. Đừng gắn tag `openapi-v*` bằng tay.
- Breaking Change (theo `oasdiff`) tăng số minor; thay đổi khác tăng patch (`scripts/next-contract-version.sh`).
- Contract Version không phải version của URI (`/api/v1`): Breaking Change không tạo `/v2`.
- Không dời `docs/openapi/openapi.json`: client đọc file ở path này.
- PR nâng dependency không được đổi contract (`dependency-contract-change.md`).

## 9. Hook local (husky)

| Hook         | Chạy                                                                                                                           | Chặn khi                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `pre-commit` | `git-policy:test`, `lint-staged`                                                                                               | Policy hỏng, file staged không qua lint/format                                   |
| `commit-msg` | `commitlint` (gọi thẳng `node node_modules/@commitlint/cli/cli.js`, vì `npx` trên Windows có thể chạy shim `.CMD` sai thư mục) | Sai Conventional Commits, tiêu đề > 90 ký tự, có AI attribution                  |
| `pre-push`   | Kiểm tra đích và tên branch, `typecheck` (bỏ qua khi nhóm thay đổi là `docs` hoặc `ci`; test chạy trên CI)                     | Push branch thẳng vào `main`/`dev`/`master`; tên branch sai mục 2; typecheck lỗi |

Push chỉ có tag (ví dụ `git push origin vX.Y.Z`) bỏ qua kiểm tra tên branch và typecheck, kể cả khi đang đứng ở `dev`. Hook có thể bị bỏ qua bằng `--no-verify`; branch protection là lớp chặn phía GitHub.

### Nhóm thay đổi

Kiểm tra nào cần chạy được quyết định theo **file thay đổi**, không theo type trong tiêu đề. `node scripts/git-policy.mjs group -` đọc danh sách file và in nhóm nặng nhất:

| Nhóm      | File                                                                                                       | Kiểm tra cần chạy                                               |
| --------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `docs`    | `*.md`, `*.mdx`                                                                                            | Format, kiểm tra tài liệu, PR title/body                        |
| `ci`      | `.github/**`                                                                                               | Chính workflow đó, PR title/body                                |
| `test`    | `*.test.*`, `*.spec.*`, `e2e/`, `test/`                                                                    | Lint, typecheck, test; không build                              |
| `tooling` | `scripts/`, `.claude/`, `.husky/`, `.agents/`, `.codex/`                                                   | Lint, typecheck và test của tooling; không build hay test `src` |
| `code`    | Mọi file khác, kể cả config ở root (`package.json`, lockfile, `tsconfig*`, config ESLint/Vitest/Vite/Next) | Đầy đủ                                                          |

Với PR, job `changes` của `ci.yml` đọc danh sách file (`scripts/ci-scope.sh`) và chỉ bật các job cần chạy:

| Job                          | Chạy khi PR đụng                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `lint`, `docs-links`, policy | Mọi PR; `lint` gồm cả format                                                                |
| `typecheck`                  | `test`, `tooling` hoặc `code`                                                               |
| `unit-test`, `e2e-test`      | `test` hoặc `code`                                                                          |
| `build`, `openapi-contract`  | `code`                                                                                      |
| `agent-config`               | Thư mục của nhóm `tooling` (kể cả `*.md`), `.github/{instructions,hooks}/` hoặc PR template |

Mọi job đều chạy khi: push lên `dev`/`main`; PR đụng file config ở root, `ci.yml` hoặc chính luật phân loại (`ci-scope.sh`, `git-policy.mjs`); PR chồng lên branch khác, vì đổi base sau đó không chạy lại CI; hoặc job `changes` lỗi. GitHub tính job bị bỏ qua là đạt.

Script mà build hoặc test của app gọi tới tính là `code`; danh sách nằm ở `APP_SCRIPT` trong `scripts/git-policy.mjs`, thêm vào đó khi `src/`, `test/` hoặc build dùng script mới (`git-policy:test` báo khi `src/` hoặc `test/` nhắc tới script chưa có trong danh sách). Type phải khớp với file: PR `docs` chỉ được sửa file nhóm `docs`, PR `test` chỉ được sửa file test (ở bất kỳ đâu, kể cả test của tooling) và file `docs`, còn PR sửa `.github/workflows/` phải có type `ci` (hoặc `revert`) để quyết định về CI không bị giấu dưới tiêu đề khác (`git-policy.mjs changes`, chạy trong `pr-title.yml`).

## 10. Bảo vệ branch trên GitHub

Cho `main` và `dev`:

- Bắt buộc Pull Request; chặn force push và xoá branch.
- Check bắt buộc: các job CI của repo, `pr-title / conventional-title` và `pr-body / template-sections`.
- Không bắt buộc review (một người phát triển); không bật linear history, vì release dùng merge commit.
- Repo cho phép squash và merge commit, tắt rebase merge, bật tự xoá branch sau merge.
- Default branch là `dev` cho tới lần release đầu tiên; sau release đó đổi sang `main`.

### Cấu hình ruleset bắt buộc cho ticket 102

Chủ repo bật ruleset cho `dev` và `main` bằng GitHub Settings → Rules → Rulesets. Chọn branches `dev` và `main`, bắt Pull Request, bắt CI pass, cấm force push và cấm xoá branch.

Required status checks trên cả hai branch, trừ chỗ ghi riêng:

- `agent-config`
- `pr-policy` (chỉ `dev`: nó từ chối PR phát hành, vì branch tên `dev`)
- `commit-message-policy`
- `lint`
- `typecheck`
- `unit-test`
- `e2e-test`
- `openapi-contract`
- `contract-guard` (Pull Request)
- `docs-links`
- `build`
- `pr-title / conventional-title`
- `pr-body / template-sections`

Để `dev` chỉ nhận squash merge: bật Allow squash merging, tắt merge commits và rebase merging cho feature PR. Để `main` nhận merge commit cho release. Không cần bật linear history vì release dùng merge commit.
