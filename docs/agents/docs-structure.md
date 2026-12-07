# Chuẩn thư mục tài liệu

<!-- Synced from the fashion-store workspace repository (shared/agents/docs-structure.md). Edit it there, not here. -->

Mọi repo trong workspace Fashion Store xếp `docs/` cùng một kiểu. Nội dung khác nhau theo repo; tên thư mục và tên file thì không. Lý do: ADR 0004 và ADR 0007 của workspace.

## Hai nhóm tài liệu

| Nhóm | Thư mục | Dùng thế nào |
|---|---|---|
| **Tài liệu chính thống** | `docs/canonical/`, cùng `DESIGN.md`, `GLOSSARY.md`, `CONTRIBUTING.md` ở gốc repo | Luật phải tuân theo khi viết code và xây tính năng |
| **Tài liệu bổ trợ** | `docs/supporting/` | Thiết kế từng tính năng, nghiên cứu, report, lịch sử. Chỉ tham khảo, không phải luật |

Khi tài liệu nói khác nhau:

1. Source và config đúng về hành vi hiện tại. Guide nói khác thì sửa guide, trừ khi source có bug.
2. ADR đúng về quyết định và lý do. Guide dẫn lại ADR, không nói ngược.
3. Tài liệu bổ trợ không bao giờ là căn cứ để viết code.

Một Ticket đang mở là căn cứ cho riêng tính năng của nó. Khi Ticket xong, quy tắc còn dùng lâu dài chuyển vào `canonical/`.

## Thư mục

Chỉ tạo thư mục khi có nội dung. Đã có thì dùng đúng tên và vai trò này.

| Thư mục | Giữ gì |
|---|---|
| `docs/README.md` | Bảng hai nhóm, mục lục các thư mục dưới đây, và mục **"Khác biệt của repo này"** liệt kê mọi thư mục hoặc luật chỉ repo này có. |
| `agents/` | Hướng dẫn cho agent: issue tracker, nhãn triage, workflow. Được có thư mục con. File sync từ workspace nằm ở đây. Đứng ngoài hai nhóm. |
| `canonical/adr/` | Quyết định kiến trúc, `NNNN-<slug>.md`. |
| `canonical/architecture/` | Hệ thống được dựng thế nào: module, runtime, luồng dữ liệu, tích hợp. |
| `canonical/conventions/` | Cách viết code ở repo này: naming, cấu trúc, ranh giới, tooling. |
| `canonical/testing/` | `strategy.md`, `traceability.md` và hướng dẫn test khác. |
| `canonical/business/` | Sản phẩm làm gì: phạm vi, actor, luật, vòng đời. |
| `supporting/plan/` | Việc cần làm và đã làm (xem dưới). |
| `supporting/research/` | Nghiên cứu và tài liệu học. Chỉ thành yêu cầu khi một Ticket hoặc ADR chấp nhận. |
| `supporting/archive/` | Tài liệu không còn áp dụng, giữ để tra. Không gì trỏ tới đây như hướng dẫn hiện hành. |
| `supporting/guides/` | Hướng dẫn thao tác: chạy app, chụp màn hình, quy trình tay. |

Repo được thêm thư mục bảng này không có (ví dụ `openapi/` của Backend). Phải liệt kê ở "Khác biệt của repo này" trong `docs/README.md`. Repo chưa dời sang cây này vẫn dùng cây cũ (`docs/plan/`, `docs/adr/`, …) tới PR dời của nó.

Mỗi file mục lục (`README.md`) trong `canonical/` mở đầu bằng dòng "**Tài liệu chính thống**: phải tuân theo khi code"; trong `supporting/` là "**Tài liệu bổ trợ**: chỉ tham khảo, không phải luật".

## ADR

Một file `canonical/adr/NNNN-<slug>.md` (workspace: `docs/adr/`), số tăng dần, không đánh lại. Khuôn chung cho mọi repo:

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

| Trường | Giá trị | Nghĩa |
|---|---|---|
| `status` | `proposed`, `accepted`, `superseded`, `deprecated` | Quyết định còn hiệu lực hay không. Bị thay một phần vẫn là `accepted`; ghi số ADR thay vào `superseded-by` và ghi chú ngay tại câu bị thay. |
| `date` | `YYYY-MM-DD` | Ngày chấp nhận. ADR cũ không ghi ngày thì lấy ngày commit đầu tiên của file. |
| `implementation` | `done`, `partial`, `not-started` | Code đã theo quyết định tới đâu. Xác minh bằng source, không bằng tracker. |
| `supersedes`, `superseded-by` | Danh sách số ADR, ví dụ `[0004]` | Hai chiều: ADR mới ghi `supersedes`, ADR cũ ghi `superseded-by`. |

- Khi `implementation` khác `done`, phải có mục `## Trạng thái triển khai` ghi phần chưa có, phần code đang làm khác, và Ticket theo dõi. Agent đọc ADR `partial` hoặc `not-started` không được coi phần chưa có là hành vi hiện tại.
- Repo được thêm heading (ví dụ `## Migration`), nhưng không bỏ bốn heading đầu. Trạng thái và ngày chỉ ghi ở frontmatter.
- Không viết lại ADR đã `accepted`. Muốn đổi quyết định thì viết ADR mới thay nó. Được sửa frontmatter, mục `## Trạng thái triển khai`, link hỏng, và thêm ghi chú thay thế hoặc ghi chú sự thật đã đổi tại câu liên quan (ví dụ "Ticket 66 đã đổi sang header").
- ADR viết trước luật ngôn ngữ (ADR 0007 của workspace) giữ nguyên lời văn tiếng Anh. Chỉ đổi heading sang khuôn trên và thêm frontmatter.

## `supporting/plan/`

```
supporting/plan/
  README.md                         trạng thái mọi Ticket và Initiative
  roadmap.md                        tuỳ chọn: việc chưa chia thành Ticket
  tasks/{todo,done,wontfix}/<ticket>/
  initiatives/<slug>/map.md         cùng issues/, research/, assets/ khi cần
```

Thư mục Ticket là `NN-<slug>`, gồm:

| File | Bắt buộc | Vai trò |
|---|---|---|
| `spec.md` | có | Yêu cầu, tiêu chí nghiệm thu và trạng thái Ticket. Nguồn gốc của trạng thái. |
| `plan.md` | khi bắt đầu làm | Các bước thực hiện. |
| `guide.md` | không | Bố cục hoặc thiết kế đích. |
| `manifest.md` | không | File trong phạm vi. |
| `metric.md` | không | Số đo trước và sau. |
| `report.md` | khi xong | Kết quả và chỗ khác so với plan. |
| `issues/` | không | Issue con. |

Dời thư mục giữa `todo/`, `done/` và `wontfix/` khi trạng thái đổi.

## Ngôn ngữ

| Loại | Ngôn ngữ |
|---|---|
| Tên file, thư mục, nhánh, identifier, route, key; code, tên test; commit, tiêu đề PR | Anh |
| Lời văn tài liệu, comment, nội dung PR, `CLAUDE.md`, `AGENTS.md` | Việt |
| Thuật ngữ | Một tên tiếng Anh theo `GLOSSARY.md`, không dịch |

Viết cho agent đọc: file agent đọc mọi phiên giữ ngắn; luật là câu mệnh lệnh ngắn; luật máy kiểm được thì để ESLint hoặc CI kiểm.

## File ở gốc repo

`README.md`, `AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md` và `CONTRIBUTING.md` (luật Git, commit và PR) ở mọi ứng dụng. `DESIGN.md` ở CMS và Storefront. `SECURITY.md` ở Backend. Tên viết hoa.

## Dời một tài liệu

Dùng `git mv`, sửa mọi link tương đối tới nó trong cùng PR. Không để lại file chuyển hướng.
