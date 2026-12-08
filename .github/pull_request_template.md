<!-- Synced from the fashion-store workspace (shared/git/github/). Edit it there, not here. -->
# Pull Request

> Chỉ mô tả những thay đổi thực tế trong PR này.
> Xóa các mục không áp dụng thay vì ghi `N/A`.
> Chỉ ghi kết quả kiểm thử và code review đã thực hiện.
> Ưu tiên liên kết tài liệu, task hoặc ticket thay vì sao chép nội dung dài.

## 1. Type

<!-- Chọn đúng một loại, trùng với type trong tiêu đề PR (Conventional Commits). Cách chọn: docs/agents/git-flow.md mục 4. -->

- [ ] feat
- [ ] fix
- [ ] refactor
- [ ] perf
- [ ] security
- [ ] chore
- [ ] docs
- [ ] test
- [ ] architecture
- [ ] style
- [ ] ci
- [ ] build
- [ ] revert

## 2. Summary

<!-- Mô tả ngắn: thay đổi gì, vì sao thay đổi, và kết quả đã xác minh. -->

- **Thay đổi:**
- **Lý do:**
- **Kết quả:**

## 3. Input / Output

### Input

<!-- Dữ liệu, request, event, điều kiện hoặc input của người dùng thực sự bị ảnh hưởng. -->

-

### Output

<!-- Response, dữ liệu thay đổi, event, UI hoặc side effect thực sự bị ảnh hưởng. -->

-

<!-- Nếu PR thay đổi API, liệt kê các API endpoint trong mục này. -->

| Method | Endpoint | Request / Response | Validation / Error |
| ------ | -------- | ------------------ | ------------------ |
|        |          |                    |                    |

## 4. Changes

<!-- Chỉ giữ các nhóm thực sự thay đổi. -->

- **API:** Endpoint, request/response, validation, HTTP hoặc error code.
- **Database:** Schema, migration, index, constraint.
- **Business Logic:** Rule, điều kiện, xử lý.
- **UI / UX:** Screen, component, tương tác.
- **Architecture:** Module boundary, dependency.
- **Configuration:** Environment variable, script, dependency.
- **Other:**

## 5. Verification

- [ ] Lint:
- [ ] Typecheck:
- [ ] Unit tests:
- [ ] Integration tests:
- [ ] E2E/API tests:
- [ ] Build:
- [ ] Browser / UI (CMS, Storefront): vi + en, light + dark, quyền theo vai trò
- [ ] Manual testing:
- [ ] Code review:

### Machine-enforced rules review

- [ ] Không log secret/token/Authorization; không log lại lỗi 5xx trong service; không try/catch chỉ để log rồi ném lại.
- [ ] Transaction chỉ cho atomic operation; idempotency/concurrency đã xét cho checkout/payment.
- [ ] Pagination `orderBy` có tie-breaker; không pre-fetch chỉ để kiểm tra tồn tại; Response DTO dùng allow-list.
- [ ] ID dùng đúng pipe (`ParseUUIDPipe`/`ParseIntPipe`); không N+1; index khớp `where`/`orderBy`.
- [ ] Đã chạy `/code-review` trên diff trước khi mở PR.

**CI Status:** Pass / Fail / Pending

## 6. Reviewer Notes

- **Breaking Changes:**
- **Risks / Limitations:**
- **Deployment / Migration:**
- **Reviewer Attention:**

## 7. References

- **Task / Issue:**
- **User Story:**
- **ADR / Documentation:**
- **Related PR:**
