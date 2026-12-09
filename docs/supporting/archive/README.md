# Lưu trữ

> **Tài liệu bổ trợ**: chỉ tham khảo, không phải luật. Luật ở [tài liệu chính thống](../../README.md).

Initiative đã đóng, giữ lại vì task đã xong hoặc ADR còn link tới làm nguồn quyết định. Tài liệu đã bị thay thế và không còn ai link tới thì xoá; bản cũ tra trong git history.

| Initiative                                                                              | Trạng thái                   | Hiện hành ở                                                                                                                             |
| --------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [src-wide-architecture-standard](initiatives/src-wide-architecture-standard/map.md)     | Xong (task 38–49)            | [ADR 0015](../../canonical/adr/0015-one-layered-architecture-for-every-module.md), [conventions](../../canonical/conventions/README.md) |
| [realign-identity-catalog](initiatives/realign-identity-catalog/map.md)                 | Xong (task 01–05)            | [`canonical/business/`](../../canonical/business/)                                                                                      |
| [fashion-store-mvp-implementation](initiatives/fashion-store-mvp-implementation/map.md) | Đóng, chuyển sang task 25–36 | [bảng task](../plan/README.md), nghiên cứu ở [`supporting/research/`](../research/)                                                     |

## Đã xoá khỏi cây

Xem lại bằng `git show <commit>:<path>` (commit là commit cuối sửa file trước khi xoá).

| Path cũ                                                                                                                                           | Commit    | Là gì, vì sao xoá                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/supporting/research/software-architect-ecommerce/{ecommerce-testing-handbook,software-testing-handbook-unified,testing-quality-extension}/` | `1d7aa41` | Ba bộ handbook kiểm thử (42 file, kèm sơ đồ), trùng nhau; phần còn dùng gộp vào [`research/testing-handbook.md`](../research/testing-handbook.md) |
| `docs/supporting/research/github-copilot-handbook.md`                                                                                             | `12eda46` | Hướng dẫn Copilot chung, không riêng repo; hướng dẫn của repo ở `docs/agents/workflows/copilot.md`                                                |
| `docs/supporting/research/architecture-and-role.md`                                                                                               | `3ffc5b6` | Ghi chú kiến trúc trước migrate (task 41–49) và lộ trình cá nhân; đã cũ, phần kiến trúc ở ADR 0015                                                |
| `docs/supporting/research/auth-abuse-control-guidance.md`                                                                                         | `1d7aa41` | Đề xuất chống lạm dụng auth; bị BR-AUTH-03, BR-AUTH-07 (chủ dự án chọn chính sách mật khẩu khác) và ADR 0027 (bỏ tra cứu đơn vãng lai) thay       |
| `docs/supporting/research/pilot-hosting-capacity.md`                                                                                              | `1d7aa41` | Đánh giá Render/Neon cho task 11 (wontfix); hạ tầng đích là AWS (`09-deployment.md`)                                                              |
| `docs/supporting/research/mvp-coverage-baseline.md`                                                                                               | `1d7aa41` | Ảnh chụp độ phủ MVP ngày 2026-11-21; trạng thái hiện hành ở [bảng task](../plan/README.md)                                                        |

Đã xoá từ trước, tra trong git history trước commit xoá: `feature-module-boundaries` và `as-built-backend-architecture` (đã được `src-wide-architecture-standard` thay thế), các issue của `fashion-store-mvp-implementation` (quyết định đã tóm tắt trong `map.md`), và `architecture-refactor-v7.md` (đã được ADR 0015 thay thế).
