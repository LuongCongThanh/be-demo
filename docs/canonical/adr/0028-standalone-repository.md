---
status: accepted
date: 2026-12-10
implementation: done
supersedes: []
superseded-by: []
---

# be-demo là repo độc lập, không còn thuộc workspace Fashion Store

## Bối cảnh

Trước đây be-demo là một trong ba ứng dụng của workspace Fashion Store (repo `fashion-store`, cùng CMS và Storefront). Workspace giữ luật chung và chép vào đây: luật kiểm thử (nguyên tắc, gate, audit, hành trình E2E full-stack), quy trình Ticket, git policy, hook và workflow PR. Hai workflow `pr-title.yml` và `pr-body.yml` gọi reusable workflow của `fashion-store`, và nhiều tài liệu trỏ sang file chỉ có ở workspace.

Chủ repo quyết định ngày 2026-12-10 tách be-demo thành repo độc lập.

## Quyết định

- be-demo tự sở hữu mọi luật nó cần: luật kiểm thử (`docs/canonical/testing/`), quy trình Ticket và git (`docs/agents/`), hook, script git policy và workflow PR. Không còn file nào "sync từ workspace".
- CMS và Storefront là client bên ngoài của API. Hợp đồng với chúng là OpenAPI đã commit và Contract Version (tag `openapi-vX.Y.Z`); quy trình nội bộ của các repo đó không thuộc repo này.
- Không có E2E full-stack qua giao diện trong repo này. Tầng cao nhất là API test chạy app thật trên Postgres và Redis thật.

## Các phương án đã cân nhắc

- Giữ workspace làm nguồn luật chung và chỉ trỏ link: người chỉ clone be-demo không đọc được luật, và CI phụ thuộc repo khác.
- Chép nguyên bộ luật của workspace: kéo theo luật của CMS, Storefront và hành trình nhiều ứng dụng không áp được ở đây.

## Hệ quả

- Luật kiểm thử, gate và audit chỉ áp cho Backend; mục E2E full-stack là N/A.
- Sửa git policy, hook hay quy trình Ticket thì sửa thẳng trong repo này.
- Thay thế một phần [ADR 0014](./0014-shared-agent-flow-native-adapters.md) (kế hoạch tách bộ cấu hình agent cho `cms` và `fe-ecommerce-nike-style`) và [ADR 0026](./0026-auth-legacy-consent-and-coordinated-release.md) (phát hành Auth cùng CMS và Storefront: nay client tự pin Contract Version).
- Tài liệu lịch sử (ADR cũ, Ticket `done`/`wontfix`, `research/`) vẫn nhắc workspace; đó là bản ghi tại thời điểm viết.

## Trạng thái triển khai

- Đã xong trong PR tách repo: workflow PR chạy tại chỗ, bỏ header sync, xoá `docs/agents/workspace.md`, luật kiểm thử đủ trong `docs/canonical/testing/`.
