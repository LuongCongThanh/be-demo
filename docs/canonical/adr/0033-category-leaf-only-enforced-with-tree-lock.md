---
status: accepted
date: 2026-12-14
implementation: done
supersedes: []
superseded-by: []
---

# Sản phẩm chỉ gán vào Danh mục lá, kiểm trong ứng dụng dưới khoá cây Danh mục

## Bối cảnh

BR-CAT-32 ([business/04](../business/04-business-rules.md)) yêu cầu Sản phẩm chỉ gán trực tiếp vào Danh mục lá: Danh mục có con không giữ Sản phẩm, và không được thêm hoặc chuyển Danh mục con vào Danh mục đang có Sản phẩm (mọi trạng thái). Quy tắc nằm giữa hai bảng (`products.category_id` và `categories.parent_id`), nên một ràng buộc cột hay FK không diễn đạt được.

Hai thao tác chạy đồng thời trên cùng một lá (gán Sản phẩm và thêm con) đều có thể qua kiểm tra rồi cùng ghi, để lại Sản phẩm ở Danh mục cha. Repo đã có khoá advisory theo giao dịch `acquireCategoryTreeWriteLock` (`pg_advisory_xact_lock`) để tuần tự hoá việc di chuyển cây. Chủ dự án chốt cách giữ quy tắc ở G1 của Ticket 118 ngày 2026-12-14.

## Quyết định

- Quy tắc Danh mục lá được kiểm trong ứng dụng, không dùng trigger hay ràng buộc DB.
- Tạo Sản phẩm, và sửa Sản phẩm khi body có `categoryId`, chạy trong `TransactionRunner.run()` và gọi `CategoryService.lockLeafForAssignment` trước khi ghi: lấy khoá cây, 404 khi Danh mục không có, 400 khi Danh mục có con. Lá ẩn (kể cả dưới tổ tiên ẩn) vẫn hợp lệ.
- Tạo Danh mục có `parentId` và đổi `parentId` lấy cùng khoá cây trong giao dịch, rồi trả 409 khi cha đích đang có Sản phẩm. Không tự chuyển Sản phẩm.
- Thứ tự khoá: khoá cây trước, khoá ngôn ngữ Danh mục sau, để hai đường ghi không khoá chéo nhau.
- Feature product chỉ gọi `CategoryService` (lớp công khai của feature category), không đọc bảng `categories`.

## Các phương án đã cân nhắc

- Trigger PostgreSQL trên `products` và `categories`: chặn cả ghi ngoài API, nhưng cần migration SQL viết tay, logic nằm ngoài code ứng dụng và khó test đơn vị. Không chọn.
- `SELECT ... FOR UPDATE` trên dòng Danh mục: khoá hẹp hơn, nhưng thêm con chỉ ghi dòng con nên không khoá dòng cha nếu không đổi thêm đường ghi; dễ sót. Không chọn.
- Dùng lại khoá advisory cây sẵn có cho cả gán Sản phẩm (chọn): không migration, một khoá cho mọi thay đổi cấu trúc cây.

## Hệ quả

- Mọi tạo/sửa Sản phẩm đổi Danh mục và mọi thay đổi cây Danh mục tuần tự hoá qua một khoá toàn cục. Với tần suất ghi Back-office hiện tại, chi phí này chấp nhận được.
- Ghi ngoài API (SQL tay, seed, script) bỏ qua quy tắc. Script rà soát của Ticket 118 (AC03) liệt kê Sản phẩm đang gán vào Danh mục có con, chạy trước khi deploy.
- Sửa Sản phẩm không gửi `categoryId` không kiểm quy tắc, để dữ liệu cũ vẫn sửa được các trường khác cho tới khi dọn.
- Test race `test/system/category-leaf-race.e2e-spec.ts` giữ quy tắc khi đồng thời.
