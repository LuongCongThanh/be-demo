**Trạng thái: Nháp — tài liệu tham khảo, không thay thế quy định của repository.**

# Chọn skill cho agent khi viết tài liệu BA và Architect

Ngày rà soát: **09/12/2026**. Đối tượng: người trong team dùng Claude Code (hoặc agent tương tự) để viết hay review tài liệu trong [`docs/canonical/business/`](../../canonical/business/), [`docs/canonical/adr/`](../../canonical/adr/) và [`docs/canonical/architecture/`](../../canonical/architecture/).

Mục đích: chỉ ra skill nào đáng dùng, skill nào nên tránh dù tên nghe có vẻ phù hợp.

## Cách rà soát và giới hạn

- Với mỗi skill, đọc frontmatter, mô tả và khoảng 30 dòng đầu của `SKILL.md`, xem số dòng và các file đi kèm, rồi đối chiếu với [`GLOSSARY.md`](../../../GLOSSARY.md), [ADR 0023](../../canonical/adr/0023-split-identity-into-auth-and-user-profile.md) và [`02-actors-permissions.md`](../../canonical/business/02-actors-permissions.md).
- Chưa đọc hết thân bài hay thư mục `references/` của từng skill, và chưa chạy thử skill trên một tài liệu thật.
- Số lượt cài trên [skills.sh](https://skills.sh/) và tên skill **không** phản ánh chất lượng. Ví dụ: `business-analyst` (1.6K lượt cài) thực chất nói về BI và dashboard, không phải viết yêu cầu. Trong bộ `sickn33/agentic-awesome-skills`, nhãn `risk:` cũng không nói gì về chất lượng.

## Nguyên tắc dùng

1. **Quy ước của repo luôn thắng**: cấu trúc [`docs/`](../../README.md), trạng thái tài liệu, frontmatter ADR (`status`, `date`, `supersedes`…), thuật ngữ trong `GLOSSARY.md`, [`AGENTS.md`](../../../AGENTS.md). Skill chỉ là cách làm. Khi skill gợi ý định dạng khác, theo repo.
2. Ưu tiên skill **đi kèm repo** (thư mục `.claude/skills/`), vì ai clone repo cũng có sẵn.
3. Skill ngoài repo là lựa chọn của từng người. Đọc `SKILL.md` trước khi cài.

## Nên dùng

### Đi kèm repo

| Skill             | Dùng cho                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain-modeling` | Chốt thuật ngữ, cập nhật `GLOSSARY.md`, ghi ADR khi một quyết định vừa ngã ngũ. Khớp nhất với cách repo đang tổ chức tài liệu.               |
| `grill-with-docs` | Đặt câu hỏi vặn một thiết kế, đối chiếu với tài liệu sẵn có trước khi chốt.                                                                  |
| `/to-spec`        | Tổng hợp cuộc trao đổi thành spec rồi đăng lên issue tracker với nhãn `ready-for-agent`. Chỉ chạy khi gõ lệnh. Đây là bản kế nhiệm `to-prd`. |
| `/to-tickets`     | Tách spec thành các Ticket.                                                                                                                  |

### Ngoài repo, cài nếu cần

| Skill                     | Dùng cho                                                                                                                                                    | Nguồn                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `requirements-writing`    | Viết business rule và yêu cầu theo mẫu EARS. Có checklist: cần thiết, không mơ hồ, mỗi câu một ý, kiểm chứng được.                                          | `sickn33/agentic-awesome-skills`; gốc từ JG Systems Consulting (CC-BY-4.0), dựa trên EARS (Mavin 2009) và hướng dẫn của NASA |
| `documentation-and-adrs`  | Viết ADR tập trung vào lý do của quyết định và các phương án bị loại.                                                                                       | `addyosmani/agent-skills` (MIT)                                                                                              |
| `senior-architect`        | Review kiến trúc dựa trên bằng chứng: đọc interface thật, không suy đoán phụ thuộc từ tên file, so sánh phương án. Bỏ qua các script đi kèm vì chỉ là stub. | `sickn33/agentic-awesome-skills`                                                                                             |
| `ddd-strategic-design`    | Checklist khi tách hoặc gộp module (subdomain, bounded context).                                                                                            | `sickn33/agentic-awesome-skills`                                                                                             |
| `system-design`           | Câu hỏi về scale, cache, hàng đợi. Có thang chấm điểm.                                                                                                      | `wondelai/skills` (MIT)                                                                                                      |
| `ddia-systems`            | Câu hỏi về mô hình dữ liệu, transaction, consistency.                                                                                                       | `wondelai/skills` (MIT)                                                                                                      |
| `technical-documentation` | Review văn phong theo style guide tài liệu developer của Google. Skill tự ghi rằng style guide của dự án được ưu tiên trước.                                | `wondelai/skills` (MIT)                                                                                                      |
| `docs-governance`         | Audit chỉ đọc: link hỏng, mục lục ADR, tài liệu lệch so với code. Skill yêu cầu dùng nguồn tài liệu sẵn có, không tạo hệ song song.                         | `affaan-m/ecc`                                                                                                               |

Cài một skill ở cấp user, ví dụ:

```bash
npx skills add addyosmani/agent-skills@documentation-and-adrs -g
```

## Nên tránh

| Skill                                                   | Lý do                                                                                                                                                       |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `business-analyst`                                      | Nội dung là BI và phân tích dữ liệu (Tableau, Power BI, KPI, mô hình dự báo), không phải viết tài liệu yêu cầu nghiệp vụ.                                   |
| `access-matrix`                                         | Ma trận quyền cho vận hành SME, xuất CSV, SQL hoặc Notion. Repo đã có ma trận Quyền theo định dạng riêng ở mục 3.2 của `02-actors-permissions.md`.          |
| `jobs-to-be-done-analyst`                               | Phân tích động cơ người dùng cho marketing và định vị sản phẩm.                                                                                             |
| `software-architecture`                                 | Tên gây hiểu nhầm. Nội dung là quy tắc viết code (arrow function, giới hạn 80 dòng) và có thể mâu thuẫn với [`conventions/`](../../canonical/conventions/). |
| `c4-context`, `c4-container`, `c4-component`, `c4-code` | Template sinh tự động, vẫn còn placeholder `[component name]` chưa được thay ngay trong phần mô tả.                                                         |
| `perfect-docs`                                          | Chuẩn cho trang tài liệu của thư viện (Learn, Guides, Reference), không hợp với backend ứng dụng.                                                           |
| `to-prd`                                                | Đã bị xoá khỏi `mattpocock/skills`. Dùng `/to-spec` thay thế.                                                                                               |

## Gợi ý theo loại việc

| Việc                                             | Skill                                        |
| ------------------------------------------------ | -------------------------------------------- |
| Thêm hoặc sửa user story, business rule (`BR-*`) | `domain-modeling`, `requirements-writing`    |
| Chốt yêu cầu một tính năng rồi tạo Ticket        | `grill-with-docs`, `/to-spec`, `/to-tickets` |
| Viết ADR                                         | `domain-modeling`, `documentation-and-adrs`  |
| Tách hoặc gộp module, review ranh giới           | `senior-architect`, `ddd-strategic-design`   |
| Quyết định về dữ liệu, hiệu năng, scale          | `ddia-systems`, `system-design`              |
| Rà soát toàn bộ tài liệu trước khi chốt cho MVP  | `docs-governance`, `technical-documentation` |
