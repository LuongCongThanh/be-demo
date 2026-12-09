# Ticket flow

<!-- Synced from the fashion-store workspace repository (shared/agents/ticket-flow.md). Edit it there, not here. -->

Một quy trình đi từ kế hoạch tới Ticket `done`, chung cho Backend, CMS, Storefront và repo workspace. Tài liệu này chỉ nói thứ tự và quyền. Quy ước chi tiết nằm ở chỗ khác:

- Tên file, artifact, kỹ năng và runner của từng repo: `docs/agents/issue-tracker.md` của repo đó (workspace: `docs/supporting/plan/README.md`).
- Branch, commit, PR, merge, release: `docs/agents/git-flow.md`.
- Feature cần cả Backend lẫn CMS hoặc Storefront: `docs/agents/workspace.md`.
- Phase, Work Item, Carry-over, audit: `docs/supporting/business-implementation/rules.md` của workspace.

## 1. Trạng thái

Bộ trạng thái chung: `todo → ready-for-agent → in-progress → done`, hoặc dừng ở `wontfix`.

| Trạng thái | Ai đặt | Nghĩa |
|---|---|---|
| `todo` | Người viết Ticket | Ticket đã viết, chưa được duyệt |
| `ready-for-agent` | **Chỉ người** | Spec đủ rõ; agent được làm khi mọi blocker đã `done` |
| `in-progress` | Agent | Agent đang làm |
| `done` | Agent | PR của Ticket đã merge vào `dev` |
| `wontfix` | Người quyết, agent ghi | Không làm; lý do ghi trong file Ticket |

Một Ticket là một file `docs/supporting/plan/tasks/<todo|done|wontfix>/NN-slug.md`, trạng thái ở `status` trong frontmatter. Khuôn file: `docs-structure.md` mục `supporting/plan/`. Thư mục `todo/`, `done/`, `wontfix/` chỉ để điều hướng; nguồn trạng thái là file Ticket.

| Repo | Trạng thái và trường riêng |
|---|---|
| Backend, Workspace | Không có |
| CMS | Không có. Trước PR chuyển Ticket của CMS: dòng `Status:` đầu mỗi file `issues/NN-slug.md`, `needs-triage` tương đương `todo`, `superseded` cho issue đã tách |
| Storefront | `review` (PR đang mở); `needs-info`, `blocked`, `ready-for-human` (runner đặt khi dừng); frontmatter có thêm `kind`, `approved`, `allow-test-changes`. Đặt `done` sau khi PR merge (ngoại lệ của bước 9) |

Map Wayfinder trong `initiatives/` dùng `claimed`, `resolved`, không phải trạng thái Ticket. Trong thời kỳ chuyển (ADR 0008 của workspace), Ticket kiểu thư mục `NN-slug/spec.md` còn hợp lệ ở repo chưa chuyển; ở đó `spec.md` là nguồn trạng thái.

Ticket cũ giữ nguyên trạng thái đã ghi, không sửa lại cho khớp bảng chung.

## 2. Quyền

- **Chỉ người:** chuyển `todo` sang `ready-for-agent`; duyệt từng PR trước khi merge (`git-flow.md` mục 7); quyết định `wontfix`; merge `dev` vào `main` và tag release; đặt secret; đổi cấu hình bảo vệ branch.
- **Agent tự làm:** đặt `in-progress` và `done`; tạo branch, commit, push, mở PR; review diff; squash merge vào `dev` khi review xong, mọi check bắt buộc xanh và người dùng đã bảo merge PR đó.
- **Agent hỏi người trước khi:** merge một PR mà muốn giải conflict thì phải viết lại tính năng; đụng file, lệnh hoặc secret bị chặn (`.agent-stop`, file được bảo vệ).

## 3. Các bước

### Lập kế hoạch

1. **Chốt quyết định.** Grill (`grill-with-docs`) theo từng đợt câu hỏi cho tới khi không còn nhánh nào mở. Thuật ngữ mới vào `GLOSSARY.md`; quyết định khó đảo ngược vào ADR.
2. **Đặt vào Phase.** Thêm Work Item vào bảng Work breakdown của Phase trong workspace; chưa có Ticket thì ghi `NEW`. Kế hoạch cuốn chiếu: một Phase nhận Ticket trước khi bắt đầu. Không mở kế hoạch mới khi Phase trước còn Carry-over làm được.
3. **Viết Ticket.** `to-spec` rồi `to-tickets`, trong `docs/supporting/plan/` của repo sở hữu, trạng thái `todo`, một file theo khuôn, chỉ có mục `## Yêu cầu`. Việc cần nhiều PR thì viết nhiều Ticket. Phụ thuộc cùng repo ghi ở `blocked-by`; repo khác hoặc Contract Version ghi ở dòng `Cross-repo blocked by:`. Thêm một dòng vào bảng `docs/supporting/plan/README.md`.
4. **Sắp thứ tự.** Chia đợt (wave), đánh dấu việc chạy song song được: kế hoạch thực hiện trong `roadmap.md` của workspace và mục "Thứ tự thực hiện" trong `docs/supporting/plan/README.md` của từng repo. Hai chỗ này không chép trạng thái.
5. **Duyệt.** Người đặt `ready-for-agent`.

### Thực hiện

6. **Kiểm trước khi bắt đầu.** Chạy `node scripts/audit.mjs --stdout` ở workspace. Chỉ bắt đầu khi mọi blocker đã `done` và repo không còn Ticket của Phase sớm hơn làm được.
7. **Làm.** Tạo branch `<prefix>/NN-slug` từ `origin/dev`, đặt `in-progress` trên branch và viết mục `## Kế hoạch` của file Ticket. Làm theo kỹ năng của repo ghi trong `issue-tracker.md`, viết test theo mức rủi ro trong chiến lược test của repo. Chạy nhiều Ticket song song thì mỗi Ticket một git worktree, tối đa khoảng 5 worktree cùng lúc.
8. **Mở PR** vào `dev` theo `git-flow.md` mục 6, ở trạng thái ready for review.
9. **Đóng Ticket trong cùng PR.** Khi đã có số PR, đẩy thêm một commit: `status: done`, `pr: #N`, mục `## Kết quả` của file Ticket, `git mv` file sang `done/`, sửa link trỏ tới nó và bảng `docs/supporting/plan/README.md`. Ticket thành `done` trên `dev` đúng lúc PR merge. Không mở PR riêng chỉ để đánh dấu `done`. `pr-policy` (R15, `scripts/check-pr-policy.ts`) kiểm trạng thái khớp thư mục và Ticket có ô `[x]` không còn ở `todo`/`ready-for-agent`.
   - **Ngoại lệ Storefront** (người dùng chốt ngày 2026-12-06): Ticket ở `review` trong lúc PR mở. Sau khi PR merge, một PR docs nhỏ vào `dev` đặt `done`, `git mv` sang `done/`, điền ngày merge và sửa chỉ mục; một PR đóng có thể gộp nhiều Ticket. Cách làm ở `issue-tracker.md` của Storefront, mục "Đóng ticket sau khi merge".
10. **Review và merge.** Review diff thật và sửa các phát hiện; CI xanh chưa đủ. Ghi kết quả vào dòng `Code review:` của PR body. Rebase lên `origin/dev`. Khi mọi check bắt buộc xanh, báo link PR và chờ người dùng xem; chỉ squash merge sau khi người dùng bảo merge.

### Hoàn tất

11. **Feature Done.** Một Ticket `done` ở một repo không làm Feature xong. Backend merge trước, CI phát hành Contract Version, consumer merge PR contract bump rồi mới merge PR tính năng; journey full-stack chạy khi có. Thứ tự chi tiết: `workspace.md`.
12. **Release.** Chỉ người: PR `dev` vào `main` bằng merge commit, tag `vX.Y.Z` (`git-flow.md` mục 8).
