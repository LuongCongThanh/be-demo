---
status: accepted
date: 2026-12-05
implementation: done
supersedes: []
superseded-by: []
---

# Sản phẩm một vòng đời, Phương thức bán chỉ bật hoặc tắt

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Một Sản phẩm bán Hàng có sẵn, May đo hoặc cả hai, vì cùng một mẫu thường có size chuẩn để bán sẵn, còn Người mua cần may riêng thì được đo Số đo riêng. Sản phẩm giữ **một** vòng đời `draft → active → archived` (BR-CAT-07). Mỗi Phương thức bán chỉ có cờ bật/tắt. Backend kiểm một luật ở mọi thao tác: Sản phẩm `active` phải có ít nhất một Phương thức bán bật và hợp lệ (BR-CAT-20). Luật này thay "mỗi Sản phẩm có ít nhất một Biến thể" cũ của BR-CAT-01.

## Các phương án đã cân nhắc

- **Mỗi Phương thức bán có vòng đời `draft/active/archived` riêng**: tả được trạng thái như "May đo đang nháp trong khi Hàng có sẵn đang bán", nhưng Sản phẩm có tới ba trạng thái để kết hợp, storefront phải suy ra Sản phẩm có hiện hay không từ nhiều nguồn, và luật đăng bán phải kiểm ở nhiều chuyển trạng thái.
- **Tách hai Sản phẩm cho cùng một mẫu** (một Hàng có sẵn, một May đo): không cần Phương thức bán, nhưng trùng tên, ảnh, mô tả, và Người mua thấy hai mục cho một mẫu.

## Hệ quả

- Tắt Phương thức bán cuối cùng của một Sản phẩm `active` bị từ chối; Admin phải chuyển `archived` trước.
- Biến thể, cân nặng (BR-CAT-06) và ảnh theo màu (BR-CAT-05) chỉ bắt buộc với Hàng có sẵn; response Sản phẩm có thể không có Biến thể. Đây là Breaking Change của Contract.
- Sản phẩm cũ được bật Hàng có sẵn khi migrate; không đổi trạng thái Sản phẩm nào.

## Trạng thái triển khai

- Đã có: vòng đời Sản phẩm `DRAFT → ACTIVE → ARCHIVED` (`ProductStatus`); Loại trang phục, Phom và kiểm Phom khi mở bán ([Ticket 79](../../supporting/plan/tasks/done/79-garment-type-fit-gender-size-charts.md)).
- Đã có ([Ticket 80](../../supporting/plan/tasks/done/80-product-offerings-publish-rule.md), PR #318): hai Phương thức bán, Giá từ, cân nặng tuỳ chọn ở Nháp, luật đăng bán BR-CAT-20/28/29 (kể cả khi Admin sửa Sản phẩm, đổi trạng thái Biến thể và xoá ảnh), ảnh chung không gắn màu.
- Đã có ([Ticket 122](../../supporting/plan/tasks/done/122-storefront-offering-listing.md), PR #325): danh sách và tìm kiếm storefront gồm Sản phẩm chỉ May đo (giá = Giá từ), giá và `inStock` thật trong mục danh sách. Vải và điều kiện May đo cần Vải đang hiện đã có (Ticket 81).
