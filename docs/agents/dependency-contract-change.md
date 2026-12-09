# Khi `contract-guard` đỏ: PR nâng dependency làm đổi API Contract

Job CI `contract-guard` chạy trên mọi PR. Với PR nâng dependency (tác giả hoặc branch Dependabot, hoặc tiêu đề `chore(deps)`, `chore(deps-dev)`, `build(deps)`), nó sinh lại `docs/openapi/openapi.json` từ code của PR và so với bản trên nhánh đích. Khác nhau thì job đỏ, và step summary có tóm tắt `oasdiff` (breaking, rồi mọi thay đổi).

Lý do: Contract Version chỉ đổi khi có người quyết định ([git-flow.md](git-flow.md#contract-version)). PR #174 nâng nhóm npm minor/patch đã làm Swagger sinh output khác, và CI phát hành `openapi-v0.8.0` dù không operation nào đổi.

## Cách xử lý

1. Đọc tóm tắt `oasdiff` trong step summary của job.
2. Chọn một trong hai:
   - **Giữ contract cũ (thường gặp):** tìm package làm đổi output (thường là `@nestjs/swagger`, `class-validator`, `class-transformer`), ghim phiên bản cũ của nó trong PR này (`npm install <package>@<bản cũ> --save-exact`, hoặc bỏ nó khỏi nhóm Dependabot trong `.github/dependabot.yml`). Chạy `npm run openapi:write`; `git diff docs/openapi/openapi.json` phải rỗng.
   - **Nhận contract mới có chủ đích:** tách thay đổi contract sang một PR riêng, tiêu đề không có scope `deps` (ví dụ `chore(contract): accept the Swagger output of @nestjs/swagger 11.3`), body ghi diff `oasdiff` và lý do. Merge PR đó trước; PR nâng dependency khi rebase sẽ không còn diff.
3. Không sửa `openapi.json` bằng tay.

Chạy ở máy: `npm run openapi:write && scripts/check-dependency-contract.sh origin/dev` (cần `oasdiff` trong PATH).
