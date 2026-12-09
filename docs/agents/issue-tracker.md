# Issue tracker: local Markdown (`docs/supporting/plan/`)

Công việc của repo được theo dõi bằng file Markdown trong [`docs/supporting/plan/`](../supporting/plan/README.md). **Không** dùng GitHub Issues.

## Conventions

- **Tạo task**: tạo file `docs/supporting/plan/tasks/todo/<NN>-<kebab-name>.md` (frontmatter `status: todo`, `pr:`, `blocked-by: []`; khuôn một file theo ADR 0008 của workspace), thêm một dòng vào bảng trong `docs/supporting/plan/README.md`.
- **Vị trí theo tình trạng**: `tasks/todo/` cho task chưa hoàn tất (`todo`, `in-progress`), `tasks/done/` cho task đã hợp nhất, `tasks/wontfix/` cho task đã quyết định không làm (ghi lý do trong file Ticket). Thư mục chỉ để điều hướng; `status` trong frontmatter vẫn là nguồn chuẩn.
- **Đọc task**: đọc file `<NN>-<kebab-name>.md` (`## Yêu cầu`, `## Kế hoạch`, `## Kết quả`). Ngoại lệ: Ticket 29 vẫn là thư mục (`spec.md`, `issues/`) cho tới khi được chia.
- **Liệt kê task**: bảng trong `docs/supporting/plan/README.md`, hoặc `grep -l "status: todo" docs/supporting/plan/tasks/todo/*.md`.
- **Cập nhật trạng thái**: sửa `status` trong frontmatter và cột Status trong bảng tổng cùng lúc.
- **Đóng task**: `status: done`, ghi `pr: #NN`, viết `## Kết quả`, rồi `git mv` file từ `tasks/todo/` sang `tasks/done/` và sửa các link trỏ tới nó.
- **Phụ thuộc**: `blocked-by` trong frontmatter (tên file không có `.md`, không kèm `todo/`/`done/`; tìm trong cả ba nhóm). Task chỉ được làm khi mọi task chặn nó đã `done`.

Khuôn một Ticket: xem [`docs/supporting/plan/README.md`](../supporting/plan/README.md#cấu-trúc).

## When a skill says "publish to the issue tracker"

Tạo file task mới trong `docs/supporting/plan/tasks/todo/` như trên.

## When a skill says "fetch the relevant ticket"

Đọc file task tương ứng trong `docs/supporting/plan/tasks/{todo,done,wontfix}/`.

## Wayfinding operations

Used by `/wayfinder`. Wayfinder maps are decision maps; their child tickets resolve decisions and are separate from implementation tasks in `docs/supporting/plan/tasks/`.

- **Map**: `docs/supporting/plan/initiatives/<effort>/map.md`.
- **Child ticket**: `docs/supporting/plan/initiatives/<effort>/issues/NN-<slug>.md`, numbered from `01`; the file exists only while the question is open. Each ticket has `Type: research|prototype|grilling|task`, `Status: open|claimed|resolved`, and an optional `Blocked by: NN, NN` line near the top.
- **Blocking**: `Blocked by` lists child-ticket numbers. A ticket is unblocked when every listed ticket is resolved (its file is gone and its answer is in the map's Decisions-so-far).
- **Frontier**: the open, unblocked, unclaimed child tickets; the lowest number goes first.
- **Claim**: set `Status: claimed` and save before starting work.
- **Resolve**: append the answer under `## Answer`, set `Status: resolved`, then move the gist of the answer into the map's Decisions-so-far and delete the child file (ADR 0008 of the workspace: no lasting `issues/`).

## Pull requests as a triage surface

**No.**
