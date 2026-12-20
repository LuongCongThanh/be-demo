# Ticket flow

Quy trình từ kế hoạch tới Ticket `done` của repo này. Tài liệu chỉ nói thứ tự và quyền; quy ước chi tiết nằm ở chỗ khác:

- Tên file, artifact, kỹ năng và runner: [`issue-tracker.md`](issue-tracker.md); chỉ mục Ticket: `docs/supporting/plan/README.md`.
- Branch, commit, PR, merge, release, Contract Version: [`git-flow.md`](git-flow.md).
- Bằng chứng test khi đóng Ticket: [`traceability.md`](../canonical/testing/traceability.md).

## 1. Trạng thái

Bộ trạng thái chung: `todo → ready-for-agent → in-progress → done`, hoặc dừng ở `wontfix`.

| Trạng thái        | Ai đặt                 | Nghĩa                                                |
| ----------------- | ---------------------- | ---------------------------------------------------- |
| `todo`            | Người viết Ticket      | Ticket đã viết, chưa được duyệt                      |
| `ready-for-agent` | **Chỉ người**          | Spec đủ rõ; agent được làm khi mọi blocker đã `done` |
| `in-progress`     | Agent                  | Agent đang làm                                       |
| `done`            | Agent                  | PR của Ticket đã merge vào `dev`                     |
| `wontfix`         | Người quyết, agent ghi | Không làm; lý do ghi trong file Ticket               |

Một Ticket là một file `docs/supporting/plan/tasks/<todo|done|wontfix>/NN-slug.md`, trạng thái ở `status` trong frontmatter. Khuôn file: `docs-structure.md` mục `supporting/plan/`. Thư mục `todo/`, `done/`, `wontfix/` chỉ để điều hướng; nguồn trạng thái là file Ticket.

Map Wayfinder trong `initiatives/` dùng `claimed`, `resolved`, không phải trạng thái Ticket. Ticket kiểu thư mục `NN-slug/spec.md` còn hợp lệ cho tới khi được chia (`docs-structure.md`); ở đó `spec.md` là nguồn trạng thái.

Ticket cũ giữ nguyên trạng thái đã ghi, không sửa lại cho khớp bảng chung.

## 2. Quyền

- **Chỉ người:** chuyển `todo` sang `ready-for-agent`; duyệt từng PR trước khi merge (`git-flow.md` mục 7); quyết định `wontfix`; merge `dev` vào `main` và tag release; đặt secret; đổi cấu hình bảo vệ branch.
- **Agent tự làm:** đặt `in-progress` và `done`; tạo branch, commit, push, mở PR; review diff; squash merge vào `dev` khi review xong, mọi check bắt buộc xanh và người dùng đã bảo merge PR đó.
- **Agent hỏi người trước khi:** merge một PR mà muốn giải conflict thì phải viết lại tính năng; đụng file, lệnh hoặc secret bị chặn (`.agent-stop`, file được bảo vệ).

## 3. Các bước

### Lập kế hoạch

1. **Chốt quyết định.** Grill (`grill-with-docs`) theo từng đợt câu hỏi cho tới khi không còn nhánh nào mở. Thuật ngữ mới vào `GLOSSARY.md`; quyết định khó đảo ngược vào ADR.
2. **Xếp chỗ.** Ticket mới vào mục "Thứ tự thực hiện" của `docs/supporting/plan/README.md`. Không mở nhóm việc mới khi nhóm trước còn Ticket làm được.
3. **Viết Ticket.** `to-spec` rồi `to-tickets`, trong `docs/supporting/plan/`, trạng thái `todo`, một file theo khuôn, chỉ có mục `## Yêu cầu`. Việc cần nhiều PR thì viết nhiều Ticket, nối bằng `blocked-by`. Thêm một dòng vào bảng `docs/supporting/plan/README.md`.
4. **Sắp thứ tự.** Chia đợt (wave), đánh dấu việc chạy song song được, trong mục "Thứ tự thực hiện" của `docs/supporting/plan/README.md`. Mục này không chép trạng thái.
5. **Duyệt.** Người đặt `ready-for-agent`.

### Thực hiện

6. **Kiểm trước khi bắt đầu.** Chỉ bắt đầu khi mọi blocker đã `done` và mục "Thứ tự thực hiện" không còn Ticket sớm hơn làm được.
7. **Làm.** Tạo branch `<prefix>/NN-slug` từ `origin/dev`, đặt `in-progress` trên branch và viết mục `## Kế hoạch` của file Ticket. Làm theo kỹ năng của repo ghi trong `issue-tracker.md`, viết test theo mức rủi ro trong chiến lược test của repo. Chạy nhiều Ticket song song thì mỗi Ticket một git worktree, tối đa khoảng 5 worktree cùng lúc.
   - Ticket thêm endpoint cần một e2e happy path; `npm run e2e:contract-report` không được báo thêm operation chưa có e2e.
8. **Mở PR** vào `dev` theo `git-flow.md` mục 6, ở trạng thái ready for review.
9. **Đóng Ticket trong cùng PR.** Khi đã có số PR, đẩy thêm một commit: `status: done`, `pr: #N`, mục `## Kết quả` của file Ticket, `git mv` file sang `done/`, sửa link trỏ tới nó (tìm bằng tên file `git grep -n "<NN>-<slug>.md"`, không bằng đường dẫn `todo/…`, vì link tương đối như `./NN-x.md` cũng phải đổi) và bảng `docs/supporting/plan/README.md`. Tìm các câu docs còn nói việc của Ticket là chưa có bằng `git grep -n "Ticket NN" -- docs/` (không liệt kê theo trí nhớ), rồi sửa từng câu. Ticket thành `done` trên `dev` đúng lúc PR merge. Không mở PR riêng chỉ để đánh dấu `done`. `pr-policy` (R15, `scripts/check-pr-policy.ts`) kiểm trạng thái khớp thư mục và Ticket có ô `[x]` không còn ở `todo`/`ready-for-agent`. R16 (cùng job, chỉ cảnh báo) nhắc khi Ticket của branch chưa `done`; PR chỉ giao một phần Ticket thì bỏ qua cảnh báo.
   - **Bằng chứng test.** Trong cùng PR đóng Ticket, đổi các dòng của Ticket trong traceability sang `PASS` theo [Ghi PASS](../canonical/testing/traceability.md#ghi-pass); Ticket chỉ `done` khi mọi dòng P0 của nó đã `PASS`.
10. **Review và merge.** Review diff thật và sửa các phát hiện; CI xanh chưa đủ. Ghi kết quả vào dòng `Code review:` của PR body. Rebase lên `origin/dev`. Khi mọi check bắt buộc xanh, báo link PR và chờ người dùng xem; chỉ squash merge sau khi người dùng bảo merge.

### Hoàn tất

11. **Contract.** PR đổi `docs/openapi/openapi.json` vào `dev` thì CI phát hành Contract Version mới ([`git-flow.md`](git-flow.md#contract-version)). CMS và Storefront là client bên ngoài, tự cập nhật bản pin; Ticket Backend không chờ họ.
12. **Release.** Chỉ người: PR `dev` vào `main` bằng merge commit, tag `vX.Y.Z` (`git-flow.md` mục 8).
