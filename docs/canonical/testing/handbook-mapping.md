# Ánh xạ kịch bản handbook

Mỗi kịch bản trong danh mục của [handbook kiểm thử](../../supporting/research/testing-handbook.md) được xếp vào một trong ba loại:

- **Luật**: khớp một luật của Backend; kiểm ở các dòng [traceability.md](traceability.md) ghi trong cột Ánh xạ (`BR-*`, `T*`, `US-*`, `CMP-*`).
- **N/A**: không áp dụng cho Backend, kèm lý do.
- **BA**: rủi ro thật nhưng luật chưa nói tới; cần người phân tích nghiệp vụ (BA, người viết `docs/canonical/business/`) xác nhận trước khi viết test. Danh sách gom ở [cuối file](#khoảng-trống-cần-ba-xác-nhận).

Mã kịch bản (`ACCOUNTS-01`, `CMS-03`...) là mã của handbook. Kịch bản chỉ thuộc giao diện (Storefront, CMS) đã được xếp N/A. Mua hàng bắt buộc có Tài khoản Khách hàng ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)), Vai trò cố định ([ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md)).

## Tài khoản và phân quyền

| Handbook    | Ánh xạ                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------- |
| ACCOUNTS-01 | US-501 AC3, BR-AUTH-01, BR-AUTH-09                                                                |
| ACCOUNTS-02 | US-501 AC4, AC5, BR-AUTH-02                                                                       |
| ACCOUNTS-03 | US-502 AC1, AC5, BR-AUTH-07                                                                       |
| ACCOUNTS-04 | US-503 AC1, AC2, BR-AUTH-01, BR-AUTH-04                                                           |
| ACCOUNTS-05 | BR-AUTH-06, US-507 AC2                                                                            |
| ACCOUNTS-06 | BR-AUTH-05, BR-AUTH-06                                                                            |
| ACCOUNTS-07 | US-502 AC3, BR-AUTH-11                                                                            |
| ACCOUNTS-08 | **BA**: chưa có luật MFA cho Quản lý shop và Admin                                                |
| ACCOUNTS-09 | Ma trận quyền (mục 3.2), Vai trò cố định                                                          |
| ACCOUNTS-10 | US-402, BR-ORD-12, Ownership                                                                      |
| ACCOUNTS-11 | US-506 AC2, CMP-04 (Khách hàng không tự đổi email); BR-AUTH-06 (Admin đổi email Quản lý shop)     |
| ACCOUNTS-12 | US-508, BR-AUTH-06. Cache riêng tư trên trình duyệt: N/A, chỉ thuộc giao diện, ngoài repo Backend |

## Danh mục, Sản phẩm, Biến thể

| Handbook   | Ánh xạ                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| CATALOG-01 | BR-CAT-16                                                                                                                 |
| CATALOG-02 | BR-CAT-16, BR-CAT-18 (đổi cha đồng thời không tạo vòng). **BA**: chưa có giới hạn độ sâu                                  |
| CATALOG-03 | BR-CAT-18                                                                                                                 |
| CATALOG-04 | **BA**: chưa có luật danh mục chính duy nhất của Sản phẩm                                                                 |
| CATALOG-05 | BR-CAT-03                                                                                                                 |
| CATALOG-06 | BR-CAT-02, BR-CAT-11                                                                                                      |
| CATALOG-07 | BR-CAT-04, BR-CAT-21 (Giá từ của May đo)                                                                                  |
| CATALOG-08 | BR-CAT-05. Alt ảnh: N/A, chỉ thuộc giao diện (CMS/Storefront), ngoài repo Backend                                         |
| CATALOG-09 | BR-CAT-07                                                                                                                 |
| CATALOG-10 | BR-CAT-09                                                                                                                 |
| CATALOG-11 | BR-CAT-16 (slug cố định nên không cần redirect). Canonical: N/A, chỉ thuộc giao diện (CMS/Storefront), ngoài repo Backend |
| CATALOG-12 | **BA**: chưa có luật chống ghi đè khi hai Quản lý shop hoặc Admin sửa cùng Sản phẩm                                       |

## Giỏ hàng

| Handbook | Ánh xạ                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| CART-01  | BR-ORD-09 (giỏ rỗng không đặt đơn được)                                                                               |
| CART-02  | BR-CRT-05, BR-CRT-06                                                                                                  |
| CART-03  | BR-CAT-08, BR-CRT-06                                                                                                  |
| CART-04  | BR-CRT-04                                                                                                             |
| CART-05  | **BA**: chưa có luật cho Biến thể trong giỏ khi Sản phẩm chuyển `archived`                                            |
| CART-06  | N/A: không còn Giỏ hàng vãng lai và Gộp giỏ (BR-CRT-02, BR-CRT-03 Bỏ, ADR 0027)                                       |
| CART-07  | Ownership giỏ                                                                                                         |
| CART-08  | BR-CRT-05, BR-CRT-06 (đồng thời)                                                                                      |
| CART-09  | N/A: giỏ lưu ở server, đọc thẳng từ PostgreSQL (BR-CRT-01); cache phía client chỉ thuộc giao diện, ngoài repo Backend |
| CART-10  | BR-CRT-01, US-508 AC1 (đăng xuất vẫn giữ giỏ)                                                                         |
| CART-11  | BR-CRT-05, BR-CRT-06 (hai request thêm cùng lúc không vượt giới hạn)                                                  |
| CART-12  | N/A: thứ tự response ở client, chỉ thuộc giao diện (CMS/Storefront), ngoài repo Backend                               |

## Giá, thuế, Voucher

| Handbook   | Ánh xạ                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------- |
| PRICING-01 | BR-ORD-07                                                                                                     |
| PRICING-02 | BR-VCH-10, BR-ORD-02                                                                                          |
| PRICING-03 | BR-VCH-04                                                                                                     |
| PRICING-04 | BR-VCH-04 (qua `Clock`)                                                                                       |
| PRICING-05 | BR-VCH-04, BR-PRC-03 (mốc theo `Clock`), BR-REV-01 (ngày theo giờ Việt Nam)                                   |
| PRICING-06 | BR-VCH-04, BR-VCH-07 (đồng thời)                                                                              |
| PRICING-07 | BR-VCH-07                                                                                                     |
| PRICING-08 | BR-VCH-01, BR-VCH-02                                                                                          |
| PRICING-09 | N/A: điều kiện Voucher không có loại trừ SKU hay danh mục (BR-VCH-04)                                         |
| PRICING-10 | BR-SHP-03                                                                                                     |
| PRICING-11 | BR-VCH-03, BR-VCH-10                                                                                          |
| PRICING-12 | BR-RET-07                                                                                                     |
| PRICING-13 | BR-ORD-02, BR-ORD-07                                                                                          |
| Thuế       | N/A: giá đã gồm VAT, không tách thuế trên Đơn hàng (BR-PRC-07); hoá đơn xuất thủ công (`06-compliance` mục 3) |

## Tồn kho

| Handbook     | Ánh xạ                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| INVENTORY-01 | BR-INV-02, BR-INV-06 (đồng thời)                                                                                    |
| INVENTORY-02 | BR-INV-05, T4                                                                                                       |
| INVENTORY-03 | BR-INV-07                                                                                                           |
| INVENTORY-04 | BR-INV-10, BR-SHP-05                                                                                                |
| INVENTORY-05 | BR-INV-11 (đồng thời)                                                                                               |
| INVENTORY-06 | BR-INV-04, dòng Rollback                                                                                            |
| INVENTORY-07 | BR-INV-02                                                                                                           |
| INVENTORY-08 | BR-INV-09                                                                                                           |
| INVENTORY-09 | N/A: Tồn kho đọc thẳng từ PostgreSQL, Redis không giữ số liệu thương mại (`architecture/04-data-consistency` mục 1) |
| INVENTORY-10 | BR-INV-08                                                                                                           |
| INVENTORY-11 | T4 (job huỷ đơn chạy lại), dòng Outbox                                                                              |
| INVENTORY-12 | Dòng Rollback (retry P2034 do caller của `TransactionRunner` làm)                                                   |

## Checkout và Đơn hàng

| Handbook    | Ánh xạ                                                              |
| ----------- | ------------------------------------------------------------------- |
| CHECKOUT-01 | BR-ORD-09                                                           |
| CHECKOUT-02 | BR-ORD-04, US-302 AC3, AC4                                          |
| CHECKOUT-03 | BR-ORD-07, BR-SHP-01                                                |
| CHECKOUT-04 | BR-VCH-04, BR-ORD-07                                                |
| CHECKOUT-05 | BR-ORD-07                                                           |
| CHECKOUT-06 | Dòng Idempotency                                                    |
| CHECKOUT-07 | Dòng Idempotency                                                    |
| CHECKOUT-08 | Dòng Rollback                                                       |
| CHECKOUT-09 | Dòng Idempotency (thử lại cùng key sau timeout trả đúng đơn đã tạo) |
| CHECKOUT-10 | BR-ORD-02                                                           |
| CHECKOUT-11 | Dòng bảng T1–T14                                                    |
| CHECKOUT-12 | BR-ORD-05, T5, T7, T9, T14                                          |
| CHECKOUT-13 | T2, BR-PAY-06                                                       |
| CHECKOUT-14 | US-402, BR-ORD-12, Ownership                                        |
| CHECKOUT-15 | Dòng Outbox                                                         |

## Thanh toán và Hoàn tiền

| Handbook   | Ánh xạ                                                    |
| ---------- | --------------------------------------------------------- |
| PAYMENT-01 | Dòng Chữ ký                                               |
| PAYMENT-02 | BR-PAY-04. Sai tiền tệ: N/A, chỉ có VND                   |
| PAYMENT-03 | BR-PAY-02                                                 |
| PAYMENT-04 | BR-PAY-03                                                 |
| PAYMENT-05 | `05-order-lifecycle` mục 4.2                              |
| PAYMENT-06 | Dòng Timeout                                              |
| PAYMENT-07 | Dòng Timeout, BR-PAY-03                                   |
| PAYMENT-08 | `05-order-lifecycle` mục 4.1, BR-PAY-05                   |
| PAYMENT-09 | BR-PAY-04.4 (thông báo failed/pending không xác nhận đơn) |
| PAYMENT-10 | BR-RET-07, BR-REF-05                                      |
| PAYMENT-11 | BR-REF-06                                                 |
| PAYMENT-12 | BR-REF-06                                                 |
| PAYMENT-13 | BR-PAY-02 (job Đối soát)                                  |
| PAYMENT-14 | Dòng Chữ ký (log không chứa secret, dữ liệu thẻ)          |

## Vận chuyển

| Handbook    | Ánh xạ                                                                                |
| ----------- | ------------------------------------------------------------------------------------- |
| SHIPPING-01 | **BA**: chưa có luật khi GHN không phục vụ địa chỉ (chỉ có ánh xạ phường/xã, US-1004) |
| SHIPPING-02 | BR-SHP-01, BR-CAT-06                                                                  |
| SHIPPING-03 | BR-ORD-07 (Tính thử có hạn, gồm phí ship)                                             |
| SHIPPING-04 | BR-SHP-02                                                                             |
| SHIPPING-05 | BR-SHP-05                                                                             |
| SHIPPING-06 | BR-SHP-06. **BA**: cách xác thực nguồn webhook GHN chưa có trong luật                 |
| SHIPPING-07 | `05-order-lifecycle` mục 4.2                                                          |
| SHIPPING-08 | T12, BR-INV-08                                                                        |
| SHIPPING-09 | BR-SHP-07. Đối chiếu tiền COD với GHN: N/A, ngoài MVP (BR-REF-04.4)                   |
| SHIPPING-10 | `05-order-lifecycle` mục 4.5, BR-SHP-08                                               |
| SHIPPING-11 | BR-SHP-05 (bàn giao lại dùng lại Vận đơn)                                             |
| SHIPPING-12 | **BA**: chưa có luật đối chiếu Cước vận chuyển thực tế với phí đã báo                 |

## Đổi trả

| Handbook   | Ánh xạ                                                                               |
| ---------- | ------------------------------------------------------------------------------------ |
| RETURNS-01 | BR-RET-01                                                                            |
| RETURNS-02 | BR-RET-08                                                                            |
| RETURNS-03 | BR-RET-07, BR-RET-08                                                                 |
| RETURNS-04 | BR-RET-02, BR-RET-03, BR-RET-10                                                      |
| RETURNS-05 | BR-RET-08 (đồng thời, mốc `k` lũy kế)                                                |
| RETURNS-06 | BR-RET-07                                                                            |
| RETURNS-07 | BR-INV-08, BR-RET-08                                                                 |
| RETURNS-08 | Ma trận quyền (mục 3.2)                                                              |
| RETURNS-09 | Quy tắc kiểm soát, BR-RET-10.2 (lịch sử sửa Lý do Đổi trả)                           |
| RETURNS-10 | BR-REF-03 (Quản lý shop hoàn thủ công, không gọi Cổng), `05-order-lifecycle` mục 4.4 |
| RETURNS-11 | `05-order-lifecycle` mục 4.4                                                         |

## Back-office (nhóm CMS của handbook)

| Handbook | Ánh xạ                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------- |
| CMS-01   | Ma trận quyền (mục 3.2), Vai trò cố định                                                                            |
| CMS-02   | Vai trò cố định, Mass assignment                                                                                    |
| CMS-03   | US-602 AC2 (xác nhận hàng loạt). **BA**: chưa nói xử lý khi một số đơn trong lô lỗi                                 |
| CMS-04   | N/A: không có user story cho import CSV                                                                             |
| CMS-05   | US-1003 AC4, `06-compliance` mục 3 (xuất đơn đã thu tiền, chỉ Admin theo ma trận quyền)                             |
| CMS-06   | BR-CAT-07, BR-CAT-20.4, BR-CAT-20.5                                                                                 |
| CMS-07   | **BA**: cùng khoảng trống với CATALOG-12                                                                            |
| CMS-08   | Quy tắc kiểm soát, CMP-07                                                                                           |
| CMS-09   | US-601 AC1, US-1301 AC1 (lọc, tìm, phân trang)                                                                      |
| CMS-10   | N/A: hộp thoại xác nhận chỉ thuộc giao diện (CMS), ngoài repo Backend; lý do bắt buộc khi huỷ xem Quy tắc kiểm soát |
| CMS-11   | **BA**: chưa có luật loại và kích thước file ảnh tải lên                                                            |
| CMS-12   | BR-AUTH-05                                                                                                          |

## Tìm kiếm, review, thông báo

| Handbook  | Ánh xạ                                                               |
| --------- | -------------------------------------------------------------------- |
| SEARCH-01 | BR-CAT-13                                                            |
| SEARCH-02 | BR-CAT-14, BR-CAT-15, BR-CAT-27                                      |
| SEARCH-03 | BR-CAT-12. **BA**: chưa có luật thứ tự phụ khi bằng nhau             |
| SEARCH-04 | BR-CAT-14, BR-CAT-15 (phân trang không trùng)                        |
| SEARCH-05 | N/A: không có search index riêng, tìm trực tiếp trên tên (BR-CAT-13) |
| SEARCH-06 | N/A: không có review trong MVP                                       |
| SEARCH-07 | N/A: không có review trong MVP                                       |
| SEARCH-08 | N/A: chỉ thuộc giao diện (CMS/Storefront), ngoài repo Backend        |
| SEARCH-09 | BR-NTF-01                                                            |
| SEARCH-10 | BR-NTF-01, dòng Outbox                                               |
| SEARCH-11 | CMP-03. Gửi email marketing: N/A, MVP chưa gửi                       |
| SEARCH-12 | BR-NTF-02, BR-AUTH-10                                                |
| SEARCH-13 | BR-NTF-01, CMP-07                                                    |

## Khoảng trống cần BA xác nhận

ACCOUNTS-08 (MFA), CATALOG-02 (độ sâu danh mục), CATALOG-04 (danh mục chính), CATALOG-12 và CMS-07 (sửa đồng thời), CART-05 (Biến thể `archived` trong giỏ), SHIPPING-01 (địa chỉ GHN không phục vụ), SHIPPING-06 (xác thực webhook GHN), SHIPPING-12 (đối chiếu cước), CMS-03 (lô xác nhận hàng loạt lỗi một phần), CMS-11 (file tải lên), SEARCH-03 (thứ tự phụ khi sắp xếp).

Khi BA bổ sung luật: thêm vào `docs/canonical/business/`, thêm dòng traceability, rồi đổi ô tương ứng ở đây thành mã luật.
