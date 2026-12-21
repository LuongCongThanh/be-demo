# Tài liệu dự án

Tài liệu chia hai nhóm theo [chuẩn tài liệu chung](agents/docs-structure.md).

| Nhóm                     | Ở đâu                                                                                          | Dùng thế nào                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Tài liệu chính thống** | [canonical/](canonical/), [GLOSSARY.md](../GLOSSARY.md), [CONTRIBUTING.md](../CONTRIBUTING.md) | Luật phải tuân theo khi viết code và xây tính năng                           |
| **Tài liệu bổ trợ**      | [supporting/](supporting/)                                                                     | Thiết kế từng tính năng, nghiên cứu, lịch sử. Chỉ tham khảo, không phải luật |
| API Contract             | [openapi/openapi.json](openapi/openapi.json)                                                   | Sinh từ code; CMS và Storefront pin theo Contract Version                    |
| Hướng dẫn agent          | [agents/](agents/)                                                                             | Execution workflow, flows, issue tracker, code review                        |

Khi tài liệu nói khác nhau: source/config đúng về hành vi hiện tại → `canonical/business/` đúng về nghiệp vụ → ADR đúng về quyết định → guide trong `canonical/`. Tài liệu bổ trợ không bao giờ là căn cứ để viết code. Ticket đang mở là căn cứ cho riêng tính năng của nó; khi xong, quy tắc còn dùng lâu dài phải chuyển vào `canonical/`.

## Tài liệu chính thống

Thứ tự đọc:

1. [`canonical/business/`](canonical/business/README.md): yêu cầu nghiệp vụ, **nguồn ưu tiên** khi có mâu thuẫn: tầm nhìn & phạm vi, vai trò & phân quyền, user stories, quy tắc nghiệp vụ (`BR-*`), vòng đời Đơn hàng, tuân thủ pháp lý.
2. [`../GLOSSARY.md`](../GLOSSARY.md): thuật ngữ chuẩn.
3. [`canonical/architecture/`](canonical/architecture/README.md): kiến trúc & thiết kế hệ thống, chia theo chủ đề và theo module; [`11-database.md`](canonical/architecture/11-database.md) là schema mục tiêu; [`12-configuration.md`](canonical/architecture/12-configuration.md) liệt kê mọi biến môi trường.
4. [`canonical/adr/`](canonical/adr/README.md): các quyết định khó đảo ngược; đọc `implementation` của từng ADR trước khi dựa vào nó.
5. [`canonical/conventions/`](canonical/conventions/README.md): quy ước code, API, config, lỗi/log, Prisma. Git, commit và PR ở [`CONTRIBUTING.md`](../CONTRIBUTING.md).
6. [`canonical/testing/`](canonical/testing/README.md): chiến lược kiểm thử Backend, traceability luật → kịch bản → tầng test và bằng chứng PASS, cổng chất lượng, audit, ánh xạ handbook.

## Tài liệu bổ trợ

| Thư mục                                           | Giữ gì                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [supporting/plan/](supporting/plan/README.md)     | Tracker: Ticket (`tasks/{todo,done,wontfix}`) và Initiative; trạng thái implement thực tế chỉ ghi ở đây       |
| [supporting/guides/](supporting/guides/README.md) | Hướng dẫn từng bước kèm code mẫu (CRUD walkthrough); minh hoạ cho `canonical/conventions/`, không phải luật   |
| [supporting/research/](supporting/research/)      | Nghiên cứu và tài liệu học (pháp lý, GHN, handbook kiểm thử); chỉ thành yêu cầu khi Ticket hoặc ADR chấp nhận |
| [supporting/archive/](supporting/archive/)        | Chỉ một `README.md`: path và commit cuối của tài liệu đã xoá, để tra bằng git                                 |

## Trạng thái tài liệu

Mỗi tài liệu ghi trạng thái ở dòng đầu:

| Trạng thái          | Ý nghĩa                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------- |
| **Nháp**            | Đang thảo luận, có thể đổi bất kỳ lúc nào.                                                |
| **Đã chốt cho MVP** | Đã review; thay đổi phải cập nhật tài liệu (và ADR nếu khó đảo ngược) trước khi sửa code. |
| **Thay thế**        | Không còn hiệu lực; ghi rõ tài liệu thay thế.                                             |

Trong nội dung, **[Giả định · kiểm chứng: …]** đánh dấu điều chưa được xác minh, kèm cách xác minh; **[Cần xác minh trước go-live]** là điều không chặn việc code nhưng phải xong trước khi mở bán thật.

## Cây thư mục

```text
docs/
├── README.md
├── agents/             # execution workflow, global skills, workflows/, issue tracker, code review
├── canonical/          # TÀI LIỆU CHÍNH THỐNG
│   ├── adr/            # quyết định đã chấp nhận
│   ├── architecture/   # 7 tài liệu hệ thống, 12 tài liệu module, README chung
│   ├── business/       # tầm nhìn, actor, user story, BR-*, vòng đời Đơn hàng, tuân thủ
│   ├── conventions/    # README + quy ước viết code theo chủ đề
│   └── testing/        # README, strategy, traceability, quality-gates, audit, handbook-mapping
├── openapi/            # openapi.json: API Contract
└── supporting/         # TÀI LIỆU BỔ TRỢ
    ├── plan/           # README, tasks/{todo,done,wontfix}
    ├── guides/         # hướng dẫn từng bước kèm code mẫu
    ├── research/       # pháp lý, GHN, handbook kiểm thử
    ├── reports/        # báo cáo có ngày: module/, retro/, audit/
    └── archive/        # README: chỉ mục tài liệu đã xoá
```

## Khác biệt của repo này

- [`openapi/openapi.json`](openapi/openapi.json) là API Contract, nằm ngoài hai nhóm. Workflow tag Contract Version (`openapi-version.yml`) và client bên ngoài (CMS, Storefront, pin theo tag `openapi-vX.Y.Z`) đọc đúng đường dẫn này; không di chuyển. Repo là độc lập: [ADR 0028](canonical/adr/0028-standalone-repository.md).
- `canonical/business/` là nguồn ưu tiên khi mâu thuẫn với `canonical/architecture/`, `canonical/adr/` hoặc `canonical/conventions/`.
- `canonical/architecture/` gồm 7 tài liệu hệ thống và 12 tài liệu module trong `modules/`; một [mục lục chung](canonical/architecture/README.md) hướng dẫn đọc. Số đầu tên file là mã chủ đề, không đánh lại số khi gộp.
- `agents/` có `global-skills.md` (danh sách skill cài toàn cục, kèm lệnh cài) và thư mục con `workflows/` (adapter theo nền tảng); xem [ADR 0034](canonical/adr/0034-global-third-party-skills.md).
- `supporting/reports/` chia theo loại báo cáo: `module/` (báo cáo hiện trạng một module), `retro/` (retrospective) và `audit/` (kiểm tra một phần của repo). Vòng đời báo cáo theo [docs-structure](agents/docs-structure.md#loại-tài-liệu).
- Ticket 29 (tạm dừng) vẫn là thư mục có `issues/` tới khi được chia thành nhiều Ticket; mọi Ticket khác là một file ([plan/README](supporting/plan/README.md#cấu-trúc)).
