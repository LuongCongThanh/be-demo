# Chuẩn thư mục tài liệu

Cách xếp `docs/` của repo này: tên thư mục và tên file cố định, nội dung theo repo. Repo là độc lập ([ADR 0028](../canonical/adr/0028-standalone-repository.md)).

## Hai nhóm tài liệu

| Nhóm                     | Thư mục                                                                          | Dùng thế nào                                                                         |
| ------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Tài liệu chính thống** | `docs/canonical/`, cùng `DESIGN.md`, `GLOSSARY.md`, `CONTRIBUTING.md` ở gốc repo | Luật phải tuân theo khi viết code và xây tính năng                                   |
| **Tài liệu bổ trợ**      | `docs/supporting/`                                                               | Thiết kế từng tính năng, nghiên cứu, report, lịch sử. Chỉ tham khảo, không phải luật |

Khi tài liệu nói khác nhau:

1. Source và config đúng về hành vi hiện tại. Guide nói khác thì sửa guide, trừ khi source có bug.
2. ADR đúng về quyết định và lý do. Guide dẫn lại ADR, không nói ngược.
3. Tài liệu bổ trợ không bao giờ là căn cứ để viết code.

Một Ticket đang mở là căn cứ cho riêng tính năng của nó. Khi Ticket xong, quy tắc còn dùng lâu dài chuyển vào `canonical/`.

## Loại tài liệu

Mỗi file Markdown trong `docs/` thuộc đúng một trong sáu loại (khuôn ở file này). Trước khi tạo file, tìm file cùng loại và cùng chủ đề; có rồi thì viết vào đó.

| Loại       | Ở đâu                                                              | Tạo file mới khi                       | Vòng đời                                                                                                                                       |
| ---------- | ------------------------------------------------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Luật       | `canonical/architecture/`, `conventions/`, `business/`, `testing/` | Có một chủ đề luật mới                 | Sửa tại chỗ cho khớp source; luật hết dùng thì xoá                                                                                             |
| ADR        | `canonical/adr/`                                                   | Có một quyết định khó đảo ngược        | Không viết lại; thay bằng ADR mới (mục ADR dưới đây)                                                                                           |
| Hướng dẫn  | `supporting/guides/`                                               | Có một quy trình thao tác tay mới      | Sửa tại chỗ; quy trình hết dùng thì xoá                                                                                                        |
| Ticket     | `supporting/plan/tasks/<trạng thái>/`                              | Có một đơn vị việc mới                 | `git mv` giữa `todo/`, `done/`, `wontfix/`; không xoá                                                                                          |
| Nghiên cứu | `supporting/research/`                                             | Có một câu hỏi nghiên cứu mới          | Mở đầu bằng ngày; thành yêu cầu chỉ khi Ticket hoặc ADR chấp nhận; hết dùng thì xoá                                                            |
| Báo cáo    | `supporting/reports/`                                              | Có một retro, review hay audit có ngày | Không sửa phần đã viết; tên file bắt đầu bằng `YYYY-MM-DD-`. Báo cáo module được thêm mục `## Cập nhật YYYY-MM-DD` ở cuối, mỗi lần một mục mới |

Ngoài sáu loại chỉ có: file `README.md` chỉ mục, `docs/agents/`, map Initiative trong `supporting/plan/initiatives/`, và `supporting/archive/README.md`.

Xoá thay vì archive: tài liệu hết áp dụng thì `git rm`, rồi thêm một dòng vào `supporting/archive/README.md`:

```markdown
| `docs/supporting/research/old-topic.md` | `a1b2c3d` | Nghiên cứu cách chia module trước ADR 0003 |
```

Cột thứ hai là commit cuối còn file (`git log -1 --format=%h -- <path>`); xem lại bằng `git show <commit>:<path>`.

## Thư mục

Chỉ tạo thư mục khi có nội dung. Đã có thì dùng đúng tên và vai trò này.

| Thư mục                   | Giữ gì                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `docs/README.md`          | Bảng hai nhóm, mục lục các thư mục dưới đây, và mục **"Khác biệt của repo này"** liệt kê mọi thư mục hoặc luật chỉ repo này có. |
| `agents/`                 | Hướng dẫn cho agent: issue tracker, nhãn triage, workflow. Được có thư mục con. Đứng ngoài hai nhóm.                            |
| `canonical/adr/`          | Quyết định kiến trúc, `NNNN-<slug>.md`.                                                                                         |
| `canonical/architecture/` | Hệ thống được dựng thế nào: module, runtime, luồng dữ liệu, tích hợp.                                                           |
| `canonical/conventions/`  | Cách viết code ở repo này: naming, cấu trúc, ranh giới, tooling.                                                                |
| `canonical/testing/`      | `strategy.md`, `traceability.md` và hướng dẫn test khác.                                                                        |
| `canonical/business/`     | Sản phẩm làm gì: phạm vi, actor, luật, vòng đời.                                                                                |
| `supporting/plan/`        | Việc cần làm và đã làm (xem dưới).                                                                                              |
| `supporting/research/`    | Nghiên cứu và tài liệu học. Chỉ thành yêu cầu khi một Ticket hoặc ADR chấp nhận.                                                |
| `supporting/reports/`     | Báo cáo có ngày: retro, review, audit.                                                                                          |
| `supporting/archive/`     | Chỉ một file `README.md`: chỉ mục tài liệu đã xoá kèm commit để xem lại.                                                        |
| `supporting/guides/`      | Hướng dẫn thao tác: chạy app, chụp màn hình, quy trình tay.                                                                     |

Repo được thêm thư mục bảng này không có (ví dụ `openapi/` của Backend). Phải liệt kê ở "Khác biệt của repo này" trong `docs/README.md`.

Mỗi file mục lục (`README.md`) trong `canonical/` mở đầu bằng dòng "**Tài liệu chính thống**: phải tuân theo khi code"; trong `supporting/` là "**Tài liệu bổ trợ**: chỉ tham khảo, không phải luật".

## ADR

Một file `canonical/adr/NNNN-<slug>.md`, số tăng dần, không đánh lại. Khuôn chung cho mọi repo:

```markdown
---
status: accepted
date: 2026-11-20
implementation: partial
supersedes: []
superseded-by: []
---

# <Quyết định, viết như một câu khẳng định>

## Bối cảnh

## Quyết định

## Các phương án đã cân nhắc

## Hệ quả

## Trạng thái triển khai
```

| Trường                        | Giá trị                                            | Nghĩa                                                                                                                                       |
| ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                      | `proposed`, `accepted`, `superseded`, `deprecated` | Quyết định còn hiệu lực hay không. Bị thay một phần vẫn là `accepted`; ghi số ADR thay vào `superseded-by` và ghi chú ngay tại câu bị thay. |
| `date`                        | `YYYY-MM-DD`                                       | Ngày chấp nhận. ADR cũ không ghi ngày thì lấy ngày commit đầu tiên của file.                                                                |
| `implementation`              | `done`, `partial`, `not-started`                   | Code đã theo quyết định tới đâu. Xác minh bằng source, không bằng tracker.                                                                  |
| `supersedes`, `superseded-by` | Danh sách số ADR, ví dụ `[0004]`                   | Hai chiều: ADR mới ghi `supersedes`, ADR cũ ghi `superseded-by`.                                                                            |

- Khi `implementation` khác `done`, phải có mục `## Trạng thái triển khai` ghi phần chưa có, phần code đang làm khác, và Ticket theo dõi. Agent đọc ADR `partial` hoặc `not-started` không được coi phần chưa có là hành vi hiện tại.
- Repo được thêm heading (ví dụ `## Migration`), nhưng không bỏ bốn heading đầu. Trạng thái và ngày chỉ ghi ở frontmatter.
- Không viết lại ADR đã `accepted`. Muốn đổi quyết định thì viết ADR mới thay nó. Được sửa frontmatter, mục `## Trạng thái triển khai`, link hỏng, và thêm ghi chú thay thế hoặc ghi chú sự thật đã đổi tại câu liên quan (ví dụ "Ticket 66 đã đổi sang header").
- ADR viết trước luật ngôn ngữ giữ nguyên lời văn tiếng Anh. Chỉ đổi heading sang khuôn trên và thêm frontmatter.

## `supporting/plan/`

```
supporting/plan/
  README.md                         trạng thái mọi Ticket và Initiative
  roadmap.md                        tuỳ chọn: việc chưa chia thành Ticket
  tasks/{todo,done,wontfix}/NN-<slug>.md
  initiatives/<slug>/map.md         cùng issues/, research/, assets/ khi cần
```

Mỗi Ticket là **một file** `NN-<slug>.md`. File Ticket là nguồn gốc của trạng thái.

```markdown
---
status: todo
pr:
blocked-by: []
---

# <Việc cần làm, viết như tiêu đề PR>

Cross-repo blocked by: —

## Yêu cầu

Vấn đề, phạm vi, ngoài phạm vi, tiêu chí hoàn tất (checklist).

## Kế hoạch

Thêm khi bắt đầu làm: các bước, branch, file trong phạm vi, cách kiểm thử, rủi ro.

## Kết quả

Thêm khi xong: đã làm gì, chỗ khác so với kế hoạch, số đo trước và sau.
```

- Repo được thêm trường frontmatter riêng (ví dụ `kind`, `approved` của Storefront) và mục con dưới ba mục trên, nhưng không thêm file.
- Việc cần nhiều PR thì chia thành nhiều Ticket, nối bằng `blocked-by`. Không có thư mục `issues/` trong Ticket. Nhóm Ticket cùng mục tiêu thì gom bằng một Initiative.
- Ảnh hay file kèm theo một Ticket để trong `supporting/plan/assets/NN-<slug>/`.
- `git mv` file giữa `todo/`, `done/` và `wontfix/` khi trạng thái đổi.

**Thời kỳ chuyển.** Ticket kiểu thư mục cũ (`NN-<slug>/spec.md` cùng `plan.md`, `report.md`, `issues/`…) còn hợp lệ trong một repo cho tới khi được chia hoặc chuyển. Ticket mới viết theo khuôn một file.

## Ngôn ngữ

| Loại                                                                                 | Ngôn ngữ                                         |
| ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Tên file, thư mục, nhánh, identifier, route, key; code, tên test; commit, tiêu đề PR | Anh                                              |
| Lời văn tài liệu, comment, nội dung PR, `CLAUDE.md`, `AGENTS.md`                     | Việt                                             |
| Thuật ngữ                                                                            | Một tên tiếng Anh theo `GLOSSARY.md`, không dịch |

Viết cho agent đọc: file agent đọc mọi phiên giữ ngắn; luật là câu mệnh lệnh ngắn; luật máy kiểm được thì để ESLint hoặc CI kiểm.

## File ở gốc repo

`README.md`, `AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md` và `CONTRIBUTING.md` (luật Git, commit và PR) ở mọi ứng dụng. `DESIGN.md` ở CMS và Storefront. `SECURITY.md` ở Backend. Tên viết hoa.

## Dời một tài liệu

Dùng `git mv`, sửa mọi link tương đối tới nó trong cùng PR. Không để lại file chuyển hướng.
