# Đề xuất Backend: Sản phẩm có Hàng có sẵn và May đo

**Trạng thái:** Bản nháp để xem xét; chưa phải Ticket triển khai hoặc căn cứ để bắt đầu code.

## Mục tiêu

Mở rộng miền Sản phẩm để hỗ trợ các loại trang phục vest, quần âu, sơ mi và gile nam/nữ; mỗi Sản phẩm có thể bán Hàng có sẵn, nhận tư vấn May đo hoặc bật cả hai phương thức.

Tài liệu này chỉ lập phạm vi phía Backend. CMS, Storefront và thứ tự liên repo thuộc kế hoạch workspace.

## Các quyết định nghiệp vụ đã chốt

- Tách Sản phẩm theo giới tính và phom.
- Nhãn size có thể dùng chung; bảng số đo tham chiếu theo loại trang phục và giới tính.
- Một Sản phẩm có thể bật Hàng có sẵn, May đo hoặc cả hai.
- Chỉ đăng Sản phẩm khi có ít nhất một phương thức bán hợp lệ:
  - Hàng có sẵn cần ít nhất một Biến thể active.
  - May đo cần offer tư vấn active.
- Bộ vest gồm áo vest và quần cùng vải; gile tùy chọn. Từng món có thể bán riêng.
- Size của từng món trong Bộ vest độc lập; Tồn kho Hàng có sẵn được trừ theo Biến thể thành phần.
- Giá Bộ vest Hàng có sẵn bằng tổng giá các Biến thể thành phần được chọn.
- May đo theo hình thức tư vấn, có giá từ và chốt giá sau tư vấn. Website thu thập lựa chọn vải/màu, phom, kiểu ve và yêu cầu; không thu Số đo, đặt cọc hay checkout.
- Khách vãng lai được gửi Yêu cầu tư vấn gắn với Sản phẩm hoặc Bộ vest và các lựa chọn đã chọn.
- Hồ sơ Số đo số hóa và snapshot Số đo cho Đơn hàng nằm ngoài phạm vi hiện tại.

## Phạm vi Backend đề xuất

### 1. Cập nhật nguồn sự thật nghiệp vụ

- Cập nhật [quy tắc Sản phẩm](../../canonical/business/04-business-rules.md), đặc biệt BR-CAT-01, để thay yêu cầu mọi Sản phẩm phải có Biến thể bằng điều kiện đăng bán theo offer.
- Cập nhật [US-802 và US-803](../../canonical/business/03-user-stories.md) cho thuộc tính trang phục, hai phương thức bán và điều kiện đăng bán.
- Bổ sung thuật ngữ miền còn thiếu vào `GLOSSARY.md`, giữ tài liệu glossary không chứa chi tiết triển khai.

### 2. Thiết kế miền dữ liệu và vòng đời

- Xác định dữ liệu loại trang phục, Giới tính, phom và tham chiếu bảng size.
- Tách khái niệm offer Hàng có sẵn và offer May đo để mỗi phương thức có trạng thái hợp lệ riêng.
- Thiết kế cấu tạo Bộ vest từ các món có thể bán rời; ràng buộc áo vest và quần cùng vải, gile tùy chọn.
- Giữ giá, SKU và Tồn kho ở cấp Biến thể Hàng có sẵn.
- Xác định dữ liệu tối thiểu của Yêu cầu tư vấn: liên hệ, Sản phẩm/Bộ vest, lựa chọn đã chọn và ghi chú; không lưu Số đo.
- Bảo đảm mọi chuyển trạng thái Sản phẩm được kiểm tra ở Backend, không dựa vào CMS.

### 3. Giải quyết quyết định còn mở trước khi triển khai

- Chốt cách Bộ vest được biểu diễn trong Giỏ hàng, Tính thử và Đơn hàng, vì miền hiện tại mua Biến thể còn Bộ vest có nhiều Biến thể thành phần.
- Xác định cách ghi nhận các thành phần và số lượng Tồn kho khi đặt, hủy, Đổi trả hoặc Hoàn tiền; bảo đảm không phát sinh bán vượt Tồn kho.
- Chốt dữ liệu lựa chọn vải/phom/ve cần được lưu theo phiên bản nào để Yêu cầu tư vấn vẫn đúng nếu danh mục lựa chọn đổi sau này.
- Rà soát việc thu thập thông tin liên hệ và yêu cầu đồng ý/lưu trữ theo các quy tắc dữ liệu cá nhân hiện có.

### 4. API, migration và kiểm thử

- Bổ sung API quản lý các offer và API tạo Yêu cầu tư vấn; hỗ trợ khách vãng lai, kiểm tra đầu vào và trả lỗi rõ ràng.
- Viết migration theo hướng an toàn; kiểm kê và phân loại Sản phẩm cũ trước khi áp dụng quy tắc đăng bán mới.
- Không tự suy đoán loại trang phục/phom từ tên, không âm thầm hạ trạng thái Sản phẩm đang bán; bản ghi chưa rõ phải được báo cáo để nhân viên xác nhận.
- Cập nhật OpenAPI Contract; CMS và Storefront chỉ tích hợp sau khi Contract Version được Backend phát hành.
- Bổ sung unit test cho quy tắc đăng bán, integration test cho ràng buộc dữ liệu/Tồn kho và API E2E cho tạo, sửa, đăng Sản phẩm cùng Yêu cầu tư vấn.
- Kiểm tra migration và hành trình E2E trên database test riêng, tuyệt đối không dùng database dev.

## Trình tự dự kiến

1. Hoàn tất cổng lập kế hoạch của workspace; bản nháp này chưa tạo Ticket và chưa cho phép bắt đầu code.
2. Chốt các quyết định miền còn mở ở trên, sau đó cập nhật glossary, quy tắc và user story.
3. Tạo Ticket Backend riêng với tiêu chí nghiệm thu và phụ thuộc liên repo rõ ràng.
4. Thiết kế/triển khai model, migration, API và test Backend; rà soát thay đổi OpenAPI.
5. Merge Backend vào `dev`, chờ Contract Version được phát hành.
6. CMS và Storefront tạo Ticket riêng, pin Contract Version đã phát hành rồi mới tích hợp.
7. Chạy kiểm thử full-stack cho Hàng có sẵn và Yêu cầu tư vấn; ghi bằng chứng vào từng Ticket.

## Tiêu chí nghiệm thu dự kiến

- Backend chỉ cho đăng khi có offer Hàng có sẵn hợp lệ, offer May đo hợp lệ, hoặc cả hai.
- Offer May đo không bắt buộc có Biến thể Hàng có sẵn.
- Quy tắc Bộ vest bảo toàn quan hệ cùng vải, gile tùy chọn, size độc lập và giá tổng theo các Biến thể thành phần.
- Yêu cầu tư vấn của khách vãng lai lưu được lựa chọn liên quan nhưng không tạo Đơn hàng/Thanh toán và không chứa Số đo.
- Thay đổi trạng thái Sản phẩm không hợp lệ bị Backend từ chối, kể cả khi gọi API trực tiếp.
- Dữ liệu cũ được kiểm kê trước; migration có bằng chứng trên môi trường test riêng và không tự thay đổi bản ghi còn mơ hồ.
- OpenAPI Contract được phát hành trước khi consumer tích hợp; API E2E chứng minh quyền, validation, lỗi và tác động dữ liệu.

## Ngoài phạm vi

- Form hoặc giao diện CMS/Storefront.
- Checkout, đặt cọc hay Thanh toán trực tuyến cho May đo.
- Hồ sơ Số đo số hóa và snapshot Số đo.
- Bật Add to Cart cho Storefront trước khi server cart và tính khả dụng hỗ trợ đầy đủ.
- Gán Phase hoặc mã Feature mới; quyết định này thuộc roadmap workspace.
