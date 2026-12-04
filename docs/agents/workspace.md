# Workspace Fashion Store

<!-- Synced from the fashion-store workspace repository (shared/agents/workspace.md). Edit it there, not here. -->

Repo này là một trong ba ứng dụng được phát triển song song:

| Ứng dụng | Repository | Cổng local |
|---|---|---|
| Backend | `be-demo` | 8080 |
| CMS | `fashion-store-cms` | 3001 |
| Storefront | `fe-ecommerce-nike-style` | 3000 |

Ba ứng dụng gặp nhau ở một điểm: **API Contract**, tài liệu OpenAPI của Backend. Nó được phát hành thành các **Contract Version** có số (git tag `openapi-vX.Y.Z` trên Backend). CMS và Storefront mỗi bên pin một Contract Version trong một file đã commit và sinh kiểu API từ đó.

## Đổi API Contract

- Backend tự tag Contract Version mới khi `docs/openapi/openapi.json` đổi trên `dev`. Breaking Change tăng số minor; thay đổi khác tăng số patch.
- Không sửa tay kiểu API đã sinh trong CMS hay Storefront. Chạy `gen:api`.
- Contract Version không phải version của URI (`/api/v1`). Breaking Change không tạo `/v2`.

## Tính năng cần cả Backend và CMS hoặc Storefront

1. Làm local với contract chưa phát hành: đặt `OPENAPI_URL=../be-demo/docs/openapi/openapi.json` trước khi chạy `gen:api`.
2. Merge PR Backend vào `dev`. CI tag và phát hành Contract Version mới.
3. Chờ PR `chore/contract-openapi-v*` mà `contract-bump.yml` mở ở CMS hoặc Storefront (hằng ngày, hoặc ở lần push kế tiếp lên `dev` của repo đó) rồi merge. Bump patch tự merge khi CI xanh; bump minor có nhãn `breaking-contract` và cần bạn sửa trên nhánh đó trước.
4. Rebase PR tính năng lên đó và chỉ merge sau bước này. CI sinh lại kiểu từ version đã pin và báo lỗi nếu PR vẫn dựa vào contract local.

Không bao giờ merge PR CMS hay Storefront chỉ chạy được với contract sinh local.
