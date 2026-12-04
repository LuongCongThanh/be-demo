# Đề xuất Backend: Sản phẩm có Hàng có sẵn và May đo

**Trạng thái:** Đã qua bước 1 (Chốt quyết định) của [Ticket flow](../../agents/ticket-flow.md) qua [map quyết định](initiatives/product-offerings/map.md), ngày 2026-12-04. Nguồn sự thật nay là `GLOSSARY.md`, [ADR 0019](../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md), [ADR 0020](../../canonical/adr/0020-suit-links-products-and-cart-holds-only-variants.md), BR-CAT-20..27 và US-806..808; khi khác nhau, các nguồn đó thắng tài liệu này. Chưa có Phase, chưa có Ticket.

## Mục tiêu

Mở rộng miền Sản phẩm cho Áo vest, Quần âu, Gile và sơ mi nam/nữ. Mỗi Sản phẩm bán Hàng có sẵn, nhận Yêu cầu tư vấn May đo, hoặc cả hai.

Tài liệu này chỉ lập phạm vi phía Backend. CMS, Storefront, gán Phase và thứ tự liên repo thuộc kế hoạch workspace.

Nguồn nghiệp vụ: [nghiên cứu nghiệp vụ may bộ vest](https://github.com/LuongCongThanh/fe-ecommerce-nike-style/blob/dev/docs/supporting/research/suit-tailoring-domain.md) của Storefront (gọi tắt là "nghiên cứu may đo"), gồm bảng "Quyết định đã chốt (phỏng vấn 2026-12-04)". Đề xuất này chỉ lấy phần Backend cần cho bản đầu.

## Thuật ngữ

Bộ vest, Áo vest, Gile, Quần âu, Số đo, May đo, Hàng có sẵn và Phom đã có trong `GLOSSARY.md` của Storefront nhưng **chưa có** trong [`GLOSSARY.md`](../../../GLOSSARY.md) của Backend. Các thuật ngữ còn lại là mới. Tất cả vào `GLOSSARY.md` của Backend ở bước 1 của Ticket flow; tên tiếng Anh dưới đây chỉ là đề xuất cho code.

| Thuật ngữ       | Tên đề xuất           | Nghĩa (theo GLOSSARY Storefront khi đã có)                                                                       |
| --------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Hàng có sẵn     | `ReadyToWear`         | Sản phẩm có sẵn để bán theo các lựa chọn màu và size xác định, qua Biến thể có SKU, giá và Tồn kho.              |
| May đo          | `Bespoke`             | Làm trang phục riêng: thợ cắt rập riêng theo Số đo và các lựa chọn đã thống nhất, qua các lần thử. Cả nam và nữ. |
| Phương thức bán | `Offering`            | Mới. Hàng có sẵn hoặc May đo của một Sản phẩm; mỗi phương thức có trạng thái riêng.                              |
| Bộ vest         | `Suit`                | Áo vest và Quần âu may cùng một loại vải; Gile là món thêm.                                                      |
| Áo vest         | `Jacket`              | Áo khoác có ve trong Bộ vest; may riêng được, không kèm quần.                                                    |
| Quần âu         | `Trousers`            | Quần đi cùng Bộ vest; Hàng có sẵn hoặc May đo.                                                                   |
| Gile            | `Waistcoat`           | Áo không tay mặc giữa sơ mi và Áo vest; món thêm của Bộ vest hoặc may riêng.                                     |
| Phom            | `Fit`                 | Độ rộng tổng thể so với cơ thể: Ôm, Vừa, Rộng. Người mua chọn Phom; thợ quyết định số cm.                        |
| Kiểu ve         | `Lapel`               | Mới. Kiểu ve Áo vest, một trong ba nhóm tuỳ chọn May đo trên web.                                                |
| Vải             | `Fabric`              | Mới. Loại vải trong danh mục của cửa hàng; một Bộ vest dùng một Vải.                                             |
| Bảng số đo      | `SizeChart`           | Mới. Số đo tham chiếu cho từng nhãn size Hàng có sẵn, theo loại trang phục và Giới tính.                         |
| Yêu cầu tư vấn  | `ConsultationRequest` | Mới. Yêu cầu May đo của Người mua gửi từ web, gắn với một mẫu và các tuỳ chọn đã chọn.                           |
| Số đo           | `Measurements`        | Kích thước cơ thể do thợ của cửa hàng đo, dùng để cắt rập May đo. Ngoài phạm vi bản đầu.                         |

## Quyết định nghiệp vụ

Nguồn "NC" là bảng quyết định của nghiên cứu may đo; nguồn "ĐX" là đề xuất của tài liệu này, chưa grill. Chưa có ADR nào; bước 1 xác nhận lại từng ý.

| #   | Quyết định                                                                                                                                                                                                   | Nguồn |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| D1  | Một Sản phẩm bật Hàng có sẵn, May đo hoặc cả hai. Chỉ đăng khi có ít nhất một Phương thức bán hợp lệ: Hàng có sẵn cần ít nhất một Biến thể `active`; May đo cần Phương thức bán May đo `active` và "Giá từ". | ĐX    |
| D2  | Cả nam và nữ. Bộ vest nữ bản đầu là Áo vest + Quần âu; chân váy để đợt sau.                                                                                                                                  | NC    |
| D3  | Bộ vest hai món là mặc định, Gile là món thêm; nhận may lẻ Áo vest, Quần âu hoặc Gile.                                                                                                                       | NC    |
| D4  | Hàng có sẵn: Sản phẩm tách theo Giới tính và Phom; nhãn size dùng chung (BR-CAT-11); Bảng số đo theo loại trang phục và Giới tính.                                                                           | ĐX    |
| D5  | Hàng có sẵn: size từng món trong Bộ vest độc lập; Tồn kho trừ theo Biến thể thành phần; giá Bộ vest bằng tổng giá các Biến thể được chọn.                                                                    | ĐX    |
| D6  | May đo trên web chỉ có ba nhóm tuỳ chọn: Vải & màu, Phom (Ôm, Vừa, Rộng), Kiểu ve. Số nút, hàng khuy, xẻ lưng, túi, lót, canvas, ly quần, gấu quần chốt khi tư vấn.                                          | NC    |
| D7  | Không có luật chặn kết hợp tuỳ chọn trên web; thợ loại kết hợp không may được khi tư vấn.                                                                                                                    | NC    |
| D8  | Web hiện "Giá từ …" cho mỗi mẫu May đo, không hiện phụ phí từng tuỳ chọn; giá chính xác báo khi tư vấn.                                                                                                      | NC    |
| D9  | Web không nhận tiền cho May đo: đặt cọc 50% và thanh toán tại cửa hàng sau buổi đo.                                                                                                                          | NC    |
| D10 | Yêu cầu tư vấn thu tên, số điện thoại, ghi chú và các tuỳ chọn đã chọn; Khách vãng lai gửi được.                                                                                                             | NC    |
| D11 | Vải có: thành phần, cấp Super (len), trọng lượng g/m, hoa văn, mùa, nhãn nguồn ("Có tại tiệm" hoặc "Đặt từ nhà cung cấp"). Lọc theo mùa, hoa văn, màu. Không hiện số mét còn lại hay lượng vải mỗi bộ.       | NC    |
| D12 | Hết vải thì cửa hàng gọi đề xuất vải thay thế; hệ thống không tự đổi.                                                                                                                                        | NC    |
| D13 | Bản đầu không lưu Số đo: chỉ thợ của cửa hàng đo, tại cửa hàng. Không chụp ảnh hay quét 3D cơ thể.                                                                                                           | NC    |
| D14 | Hàng có sẵn được sửa cơ bản (gấu quần, dài tay) miễn phí tại cửa hàng; không tính là May đo và hệ thống không ghi nhận.                                                                                      | NC    |

## Phạm vi Backend đề xuất

### 1. Nguồn sự thật nghiệp vụ cần sửa

Trong [quy tắc nghiệp vụ](../../canonical/business/04-business-rules.md):

- **BR-CAT-01** ("Mỗi Sản phẩm có ít nhất một Biến thể"): thay bằng điều kiện đăng bán D1.
- **BR-CAT-02** ("Mọi Biến thể có đủ size và màu"): chỉ áp dụng cho Biến thể Hàng có sẵn.
- **BR-CAT-04**: giá Bộ vest Hàng có sẵn là tổng giá Biến thể thành phần (D5); "Giá từ" của May đo không phải giá bán.
- **BR-CAT-05**: ảnh của Sản phẩm chỉ có May đo không gắn với màu Biến thể.
- **BR-CAT-06**: chốt Sản phẩm chỉ có May đo có còn bắt buộc cân nặng không (không giao qua GHN từ web).
- **BR-CAT-08**: nhãn "Hết hàng" chỉ xét Hàng có sẵn; Sản phẩm còn May đo vẫn nhận Yêu cầu tư vấn.
- **BR-CAT-09**: thêm Phương thức bán, Vải và Bảng số đo vào quy tắc không xoá cứng.
- **BR-CAT-11**: thêm Bảng số đo (D4), ai quản lý, quy tắc ẩn/xoá.
- **BR-CAT-14**: Giới tính hiện có Nam, Nữ, Trẻ em, Unisex. Chốt Áo vest, Quần âu, Gile có được để Unisex không (D2, D4).
- Thêm nhóm quy tắc cho Bộ vest (D3, D5), Vải (D11, D12) và Yêu cầu tư vấn (D6–D10).

Trong [user story](../../canonical/business/03-user-stories.md):

- **US-802**: hiện tiêu chí là sinh ma trận Biến thể. Thêm loại trang phục, Phom, Phương thức bán; ma trận Biến thể chỉ cho Hàng có sẵn.
- **US-803**: hiện tiêu chí là `draft → active → archived`. Thêm điều kiện đăng bán D1.
- User story mới: Admin quản lý Vải và Bộ vest; Người mua gửi Yêu cầu tư vấn; Staff xem và xử lý Yêu cầu tư vấn.

Dữ liệu cá nhân: Yêu cầu tư vấn chứa tên và số điện thoại (dữ liệu cá nhân cơ bản), nên theo [06-compliance.md](../../canonical/business/06-compliance.md): xin đồng ý không tick sẵn và lưu bằng chứng (CMP-01, CMP-02), ẩn danh khi có Yêu cầu xoá dữ liệu (CMP-05), ghi lịch sử Staff xem (CMP-07), thời hạn lưu (mục 5). Nghiên cứu may đo ghi Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP có hiệu lực từ 01/01/2026, thay Nghị định 13/2023; cần đối chiếu `06-compliance.md` với hai văn bản này.

### 2. Thiết kế miền dữ liệu và vòng đời

- Loại trang phục, Phom và Bảng số đo. Schema đã có `Product.gender` (enum `Gender`, mặc định `UNISEX`).
- Phương thức bán Hàng có sẵn và May đo tách riêng, mỗi cái có trạng thái hợp lệ riêng; May đo có "Giá từ".
- Danh mục Vải theo D11, và tập Vải, Kiểu ve áp dụng cho từng mẫu May đo.
- Bộ vest liên kết các Sản phẩm thành phần bán riêng được; Backend kiểm Áo vest và Quần âu cùng Vải, Gile tùy chọn.
- Giá, SKU và Tồn kho giữ ở cấp Biến thể Hàng có sẵn.
- Yêu cầu tư vấn theo D10 kèm bằng chứng đồng ý; không lưu Số đo, không tạo Đơn hàng hay Thanh toán. Có vòng đời xử lý của Staff (ví dụ mới → đã liên hệ → đóng).
- Mọi chuyển trạng thái Sản phẩm được kiểm ở Backend, không dựa vào CMS.

### 3. Quyết định còn mở (cho bước grill)

- **Sơ mi.** Nghiên cứu may đo chỉ khảo sát Áo vest, Quần âu, Gile. Chốt sơ mi bán Hàng có sẵn, May đo, hay cả hai.
- **Phom của Hàng có sẵn.** GLOSSARY Storefront định nghĩa Phom là lựa chọn của Người mua khi May đo. Chốt D4 (tách Sản phẩm Hàng có sẵn theo Phom) dùng cùng thuật ngữ hay một thuộc tính khác.
- **Bộ vest Hàng có sẵn trong Giỏ hàng, Tính thử và Đơn hàng.** Hiện `CartItem` chỉ có `variantId` (unique `[cartId, variantId]`), nên Bộ vest nhiều Biến thể cần cách biểu diễn mới. Chốt cả snapshot giá (`priceSnapshot`) và hành vi khi một món hết hàng hoặc đổi giá.
- **Tồn kho Bộ vest khi đặt, huỷ, Đổi trả, Hoàn tiền.** Phải giữ BR-INV-03 (Giỏ hàng không Giữ hàng), BR-INV-04/05 (trừ Tồn kho COD, Giữ hàng 15 phút khi thanh toán online), BR-INV-06 (thiếu bất kỳ món nào thì không tạo đơn) và BR-REF-06 (Hoàn tiền không vượt số thực nhận). Chốt Đổi trả một món lẻ trong Bộ vest.
- **Phiên bản tuỳ chọn May đo.** Lưu Vải, Phom, Kiểu ve trong Yêu cầu tư vấn theo phiên bản nào để vẫn đúng khi danh mục đổi.
- **Sản phẩm chỉ có May đo trên Storefront.** Có hiện trong danh sách, bộ lọc, tìm kiếm (BR-CAT-13) và sắp xếp bán chạy (BR-CAT-12) không.
- **Chống lạm dụng Yêu cầu tư vấn** từ Khách vãng lai: giới hạn tần suất, chống spam.
- **Thời hạn lưu Yêu cầu tư vấn** và việc đưa nó vào Yêu cầu xoá dữ liệu (CMP-05).
- **ADR** cho cấu trúc Phương thức bán và cách biểu diễn Bộ vest, vì cả hai khó đảo ngược.

### 4. API, migration và kiểm thử

- API cho Admin quản lý Phương thức bán, Vải, Kiểu ve, Bảng số đo và Bộ vest; API cho Người mua (kể cả Khách vãng lai) đọc Vải và tạo Yêu cầu tư vấn; API cho Staff xem và đổi trạng thái Yêu cầu tư vấn.
- Migration an toàn: kiểm kê và phân loại Sản phẩm cũ trước khi áp quy tắc đăng bán mới. Không suy đoán loại trang phục hay Phom từ tên, không âm thầm hạ trạng thái Sản phẩm đang bán; bản ghi chưa rõ được báo cáo để nhân viên xác nhận.
- OpenAPI Contract: bỏ "mỗi Sản phẩm có ít nhất một Biến thể" khiến response Sản phẩm có thể không có Biến thể, nên khả năng cao là **Breaking Change** (tăng minor theo [workspace.md](../../agents/workspace.md)). Đánh giá chính thức khi viết Ticket.
- Test: unit test cho quy tắc đăng bán và Bộ vest; integration test cho ràng buộc dữ liệu và Tồn kho; API E2E cho tạo, sửa, đăng Sản phẩm, Vải và Yêu cầu tư vấn. Migration và E2E chạy trên database test riêng, không dùng database dev.

## Trình tự dự kiến

Theo [Ticket flow](../../agents/ticket-flow.md):

1. **Chốt quyết định:** grill D1–D14 và mục 3; ghi thuật ngữ vào `GLOSSARY.md` và ADR; sửa quy tắc và user story ở mục 1. Các câu hỏi mở được theo dõi trong [map quyết định](initiatives/product-offerings/map.md).
2. **Đặt vào Phase:** thêm Work Item vào Phase trong workspace.
3. **Viết Ticket** Backend với tiêu chí nghiệm thu và phụ thuộc liên repo.
4. **Thực hiện** theo mục 2 và 4; Backend merge trước để CI phát hành Contract Version, consumer tích hợp sau.

## Tiêu chí nghiệm thu dự kiến

- Backend chỉ cho đăng Sản phẩm có ít nhất một Phương thức bán hợp lệ (D1); từ chối chuyển trạng thái không hợp lệ kể cả khi gọi API trực tiếp.
- Sản phẩm chỉ có May đo đăng được mà không cần Biến thể, và có "Giá từ".
- Sản phẩm lưu loại trang phục, Giới tính và Phom; Bảng số đo tra được theo loại trang phục và Giới tính.
- Bộ vest: Áo vest và Quần âu cùng Vải, Gile tùy chọn; với Hàng có sẵn, size từng món độc lập và giá bằng tổng Biến thể thành phần; từng món vẫn bán riêng được.
- Đặt Bộ vest Hàng có sẵn trừ Tồn kho từng Biến thể thành phần; thiếu một món thì không tạo đơn.
- Vải lưu đủ trường D11 và lọc được theo mùa, hoa văn, màu; API công khai không trả số mét còn lại.
- Yêu cầu tư vấn của Khách vãng lai lưu tên, số điện thoại, ghi chú, Vải & màu, Phom, Kiểu ve và bằng chứng đồng ý; không tạo Đơn hàng hay Thanh toán, không chứa Số đo; Staff xem và đổi trạng thái được, lượt xem được ghi lịch sử.
- Dữ liệu cũ được kiểm kê trước; migration có bằng chứng trên môi trường test riêng và không tự đổi bản ghi mơ hồ.

## Ngoài phạm vi

- Giao diện CMS và Storefront, kể cả người mẫu 3D và Add to Cart cho Bộ vest.
- Đặt cọc, checkout hay Thanh toán trực tuyến cho May đo (D9).
- Lưu Số đo, lịch sử Số đo, lần đo và lần thử, tiến độ đơn May đo. Nghiên cứu may đo đã chốt cho giai đoạn sau: mỗi lần đo là một bản mới, phải có đồng ý trước khi lưu, tự xoá sau 3 năm không đặt may; chờ luật sư kết luận Số đo có là dữ liệu nhạy cảm không.
- Luật chặn kết hợp tuỳ chọn (D7) và các tuỳ chọn chốt khi tư vấn (D6).
- Chân váy cho Bộ vest nữ (D2).
