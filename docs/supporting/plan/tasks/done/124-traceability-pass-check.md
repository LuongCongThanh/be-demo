---
status: done
pr: #331
blocked-by: []
---

# Kiểm ô PASS của bảng traceability bằng script

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** [Ghi PASS](../../../../canonical/testing/traceability.md#ghi-pass) đòi test mà ô `PASS` dẫn phải có tên bắt đầu bằng mã của dòng. Chưa có gì kiểm luật này: ở [Ticket 83](../done/83-suits.md), các ô PASS sai luật chỉ bị review phát hiện sau khi merge, tốn 2 commit sửa (retro 6). Đây là luật máy móc, nên cần một check chứ không chỉ một dòng trong tài liệu.

**Phạm vi.**

- [x] `scripts/check-traceability.ts`: với mỗi ô Test có `PASS` trong `docs/canonical/testing/traceability.md`, mỗi file test được dẫn phải tồn tại, và có ít nhất một `it`/`test` có tên bắt đầu bằng một mã của dòng (mã con như `BR-CAT-26.4` tính cho dòng có mã đó). Lỗi chỉ ra dòng, mã và file.
- [x] Test cho script (`scripts/*.spec.ts`), gồm: ô hợp lệ, file không tồn tại, file không có test mang mã, dòng nhiều mã, ô có cả `PASS` và `Not assessed`.
- [x] Nối vào `npm run conventions:check` (hoặc một job CI riêng) để PR đỏ khi vi phạm. Thêm vào `APP_SCRIPT` của `scripts/git-policy.mjs` nếu cần ([gotcha](../../../../../.delivery/gotchas/git-policy.md)).
- [x] Sửa các ô PASS hiện có vi phạm: đổi tên test cho mang mã, hoặc đưa phần đó về `Not assessed`. Ước lượng nhanh khi retro 6 ra khoảng 10 ô nghi vi phạm (BR-CAT-01, 22, 25, 26, 29.x, BR-AUTH-11); script quyết định danh sách thật.

**Ngoài phạm vi.** Kiểm SHA và lệnh trong ô PASS; kiểm test có thật sự chạy kịch bản của dòng (vẫn là việc của review).

**Tiêu chí hoàn tất.**

- [x] Script đỏ trên một ô PASS sai luật và xanh trên bảng hiện tại sau khi sửa.
- [x] `npm run conventions:check`, `npm run test:scripts`, `npm run lint`, `typecheck` đạt.

## Kết quả

PR #331. `scripts/check-traceability.ts` chạy trong `npm run conventions:check`, nên job `lint` của CI đỏ khi một ô `PASS` vi phạm. Mỗi nhóm `<test path> @ <sha>` phải trỏ tới file có thật, trong đó có `it`/`test` đang chạy mang mã của dòng. Mọi mã trước `:` của tên test đều tính, mã con tính cho dòng của nó; `.skip`, `.todo` và comment không tính. Ô `PASS` không có bằng chứng là lỗi.

- **Trước:** script tạm khi retro 6 nghi khoảng 10 ô; luật chặt ra 8 vi phạm, theo luật đã chốt còn 5.
- **Sau:** 0 vi phạm. Ba test đổi tên sang BR-CAT-29.1, 29.3, 29.4; `test/admin/catalog/product-images.e2e-spec.ts` bị bỏ khỏi bằng chứng của dòng BR-CAT-29.1/29.2 vì kiểm kịch bản khác.
- **Test:** `scripts/check-traceability.spec.ts`, TC-TRACE-001..012. `APP_SCRIPT` không đổi: app và e2e không import script mới.
- **Chi tiết:** `.delivery/tickets/124-traceability-pass-check/`.
