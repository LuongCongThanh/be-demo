# 06. Tuân thủ pháp lý

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).
>
> ⚠️ **Tài liệu này không phải tư vấn pháp lý.** Danh sách văn bản dưới đây được tổng hợp để định hướng thiết kế hệ thống. Các mục có nhãn **[Cần xác minh trước go-live]** phải được pháp chế hoặc kế toán của doanh nghiệp kiểm tra lại hiệu lực và nội dung; chúng không chặn việc viết code, nhưng là điều kiện go-live (mục 6).

## 1. Các văn bản liên quan

| Lĩnh vực               | Văn bản                                                                                                     | Ghi chú                                                                                                                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dữ liệu cá nhân        | Luật Bảo vệ dữ liệu cá nhân 2025 (Luật số 91/2025/QH15), hiệu lực từ 01/01/2026, và các nghị định hướng dẫn | Căn cứ chính từ 01/01/2026, thay cho Nghị định 13/2023/NĐ-CP mà bản plan ban đầu dùng. **[Cần xác minh trước go-live]** đối chiếu các yêu cầu ở mục 2 (đồng ý, thời hạn xử lý yêu cầu xoá, thông báo sự cố, hồ sơ chuyển dữ liệu ra nước ngoài) với luật và nghị định hướng dẫn |
| Hoá đơn điện tử        | Nghị định 123/2020/NĐ-CP, sửa đổi bởi Nghị định 70/2025/NĐ-CP (hiệu lực từ 01/06/2025)                      | Nghị định 70 siết việc xuất hoá đơn cho từng lần bán lẻ. **[Cần xác minh trước go-live]** với kế toán, xem mục 3                                                                                                                                                                |
| Thương mại điện tử     | Nghị định 52/2013/NĐ-CP (sửa đổi bởi Nghị định 85/2021/NĐ-CP)                                               | Website bán hàng phải **thông báo với Bộ Công Thương**. **[Cần xác minh trước go-live]** văn bản mới thay thế, nếu có                                                                                                                                                           |
| Bảo vệ người tiêu dùng | Luật Bảo vệ quyền lợi người tiêu dùng 2023                                                                  | Yêu cầu công khai thông tin, chính sách đổi trả và giải quyết khiếu nại                                                                                                                                                                                                         |

Nghiên cứu nền cho các mục **[Cần xác minh trước go-live]** (chỉ tham khảo, chưa được pháp chế xác nhận): [dữ liệu cá nhân](../../supporting/research/vietnam-data-protection-obligations.md), [hoá đơn điện tử](../../supporting/research/vietnam-e-invoicing-obligations.md), [thông báo website thương mại điện tử](../../supporting/research/vietnam-ecommerce-notification.md).

## 2. Dữ liệu cá nhân

### 2.1. Dữ liệu thu thập

| Dữ liệu                                                                               | Của ai                           | Mục đích                            |
| ------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------- |
| Họ tên, số điện thoại, địa chỉ giao hàng                                              | Khách hàng                       | Giao hàng, liên hệ về đơn           |
| Email                                                                                 | Khách hàng (bắt buộc)            | Đăng nhập, gửi thông báo đơn        |
| Mật khẩu (chỉ lưu dạng băm)                                                           | Khách hàng                       | Xác thực                            |
| Lịch sử đơn hàng                                                                      | Khách hàng                       | Thực hiện hợp đồng mua bán, kế toán |
| Ngôn ngữ đã chọn                                                                      | Khách hàng                       | Hiển thị và gửi email đúng ngôn ngữ |
| Thông tin xuất hoá đơn công ty (tên công ty, mã số thuế, địa chỉ, email nhận hoá đơn) | Người mua yêu cầu hoá đơn        | Xuất hoá đơn (mục 3)                |
| Liên kết Google                                                                       | Khách hàng đăng nhập bằng Google | Đăng nhập                           |
| Bằng chứng đồng ý (CMP-02)                                                            | Khách hàng                       | Chứng minh đã xin đồng ý            |
| Địa chỉ IP, thông tin phiên                                                           | Mọi người dùng                   | Bảo mật, chống gian lận             |

Hệ thống **không** lưu thông tin thẻ hoặc tài khoản thanh toán; phần này do VNPay và MoMo xử lý. Khi hoàn tiền đơn COD bằng chuyển khoản, hệ thống cũng **không** lưu số tài khoản ngân hàng của Người mua, chỉ lưu mã giao dịch và 4 số cuối tài khoản nhận (BR-REF-04, [ADR 0018](../adr/0018-cod-refund-without-stored-bank-account.md)).

### 2.2. Yêu cầu chức năng

| Mã       | Yêu cầu                                                                                                                                                                                                                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CMP-01   | **Xin đồng ý** xử lý dữ liệu cá nhân khi đăng ký tài khoản, bằng form hoặc lần đầu đăng nhập Google: một checkbox **không được tick sẵn**, kèm liên kết tới chính sách bảo mật. Checkout không hỏi lại, vì chỉ Khách hàng đã đăng nhập mới đặt đơn ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)).                                    |
| CMP-02   | Lưu **bằng chứng đồng ý**: phiên bản chính sách, thời điểm, kênh (đăng ký hoặc trong tài khoản) và người đồng ý.                                                                                                                                                                                                                                     |
| CMP-03   | Đồng ý nhận **email marketing** là một lựa chọn **riêng**, không gộp với đồng ý xử lý dữ liệu để giao hàng. MVP chưa gửi email marketing nhưng vẫn lưu lựa chọn này.                                                                                                                                                                                 |
| CMP-04   | Khách hàng xem và sửa được dữ liệu cá nhân của mình trong tài khoản, trừ email (US-506 AC2).                                                                                                                                                                                                                                                         |
| CMP-05   | **Yêu cầu xoá dữ liệu.** Gồm CMP-05.1 tới 05.8.                                                                                                                                                                                                                                                                                                      |
| CMP-05.1 | Người mua được gửi **Yêu cầu xoá dữ liệu**.                                                                                                                                                                                                                                                                                                          |
| CMP-05.2 | Khi xử lý, hệ thống **ẩn danh** thông tin cá nhân: tên, điện thoại, email, địa chỉ, email nhận hoá đơn.                                                                                                                                                                                                                                              |
| CMP-05.3 | Hệ thống giữ lại dữ liệu đơn hàng cần cho kế toán và thuế, kể cả tên công ty, mã số thuế và địa chỉ công ty trên thông tin xuất hoá đơn.                                                                                                                                                                                                             |
| CMP-05.4 | Yêu cầu chỉ được bắt đầu xử lý khi mọi Đơn hàng liên quan ở trạng thái cuối và không còn Hoàn tiền chờ.                                                                                                                                                                                                                                              |
| CMP-05.5 | Khi bắt đầu xử lý, yêu cầu chuyển sang Đang xử lý. Yêu cầu chỉ chuyển Hoàn tất, và ghi thời điểm hoàn tất, khi mọi bước ẩn danh bắt buộc đã thành công. Nếu một bước lỗi, yêu cầu giữ Đang xử lý để thử lại và cảnh báo.                                                                                                                             |
| CMP-05.6 | Tài khoản Khách hàng bị ẩn danh chỉ giữ hash của email để chặn đăng ký lại (BR-AUTH-09).                                                                                                                                                                                                                                                             |
| CMP-05.7 | Yêu cầu của Khách hàng áp cho mọi Đơn hàng của Tài khoản đó. Không còn đơn vãng lai chưa gắn Tài khoản ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)).                                                                                                                                                                                |
| CMP-05.8 | Yêu cầu Khách hàng gửi trong tài khoản coi như đã xác minh. Yêu cầu ghi nhận qua kênh hỗ trợ phải được Quản lý shop xác minh người yêu cầu trước khi xử lý. Nếu xác minh thất bại, Quản lý shop chuyển yêu cầu sang **Từ chối** và bắt buộc nhập lý do; thao tác được ghi lịch sử, Từ chối là trạng thái cuối và người yêu cầu được gửi yêu cầu mới. |
| CMP-06   | Yêu cầu xoá được xử lý trong thời hạn quy định **[Cần xác minh trước go-live]**, hệ thống ghi lại thời điểm nhận và thời điểm hoàn thành.                                                                                                                                                                                                            |
| CMP-07   | Mọi lượt Quản lý shop xem dữ liệu cá nhân của Người mua đều được ghi lịch sử: mở chi tiết Khách hàng, mở chi tiết Đơn hàng, tìm đơn theo số điện thoại. Mở danh sách đơn thì không ghi.                                                                                                                                                              |
| CMP-08   | Khi triển khai lên AWS region Singapore (dữ liệu ra ngoài lãnh thổ Việt Nam), doanh nghiệp phải lập **hồ sơ đánh giá tác động chuyển dữ liệu cá nhân ra nước ngoài** theo quy định **[Cần xác minh trước go-live]**.                                                                                                                                 |
| CMP-09   | Có quy trình thông báo khi xảy ra **sự cố lộ lọt dữ liệu**, trong thời hạn quy định **[Cần xác minh trước go-live]**.                                                                                                                                                                                                                                |

## 3. Hoá đơn điện tử

- **MVP**: hệ thống **không** tích hợp hoá đơn điện tử. Kế toán xuất hoá đơn thủ công bằng phần mềm hoá đơn bên ngoài.
- Để hỗ trợ kế toán, back-office cung cấp **danh sách đơn đã thu tiền theo ngày**, xuất được ra file (CSV/Excel), kèm thông tin xuất hoá đơn nếu Người mua yêu cầu. Kế toán không có Tài khoản trong hệ thống: Admin xuất file rồi gửi cho kế toán.
- Checkout cho phép Người mua **yêu cầu xuất hoá đơn công ty** (tên công ty, mã số thuế, địa chỉ, email nhận hoá đơn).
- **Giai đoạn 2**: tích hợp tự động với nhà cung cấp hoá đơn điện tử.
- **[Cần xác minh trước go-live]** với kế toán: theo Nghị định 70/2025/NĐ-CP, có còn được xuất hoá đơn tổng hợp cuối ngày cho bán lẻ hay bắt buộc xuất theo từng giao dịch. Nếu bắt buộc theo từng giao dịch, đưa tích hợp nhà cung cấp hoá đơn điện tử vào trước go-live dưới dạng một adapter mới; dữ liệu cần thiết (`invoice_info`, Dòng đơn hàng, thời điểm thu tiền) đã có trong mô hình dữ liệu.

## 4. Thông tin bắt buộc công khai trên website

Website phải công khai:

- Thông tin doanh nghiệp: tên, địa chỉ, mã số thuế, số điện thoại, email.
- Chính sách: bảo mật, đổi trả, vận chuyển, thanh toán, giải quyết khiếu nại.
- Logo "Đã thông báo Bộ Công Thương" sau khi hoàn thành thủ tục.

**MVP**: các nội dung này là nội dung tĩnh trong repo Frontend, sửa qua Pull Request và deploy lại. Backend **không** lưu và Admin không sửa được trên back-office, vì các nội dung này hiếm khi đổi. Khi cần Admin tự sửa thì đưa vào giai đoạn sau.

Riêng phiên bản chính sách bảo mật mà Người mua đồng ý vẫn được Backend lưu cùng bằng chứng đồng ý (CMP-02). Theo [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md), form gửi phiên bản của nội dung đã hiển thị; Backend kiểm phiên bản được chấp nhận rồi lưu đúng bản đó, không tự gán phiên bản hiện tại thay cho bản người dùng đã thấy.

Khách hàng Chờ kích hoạt thiếu Bằng chứng đồng ý bổ sung khi kích hoạt theo [BR-AUTH-11](./04-business-rules.md). Bằng chứng đã có không tự hết hiệu lực chỉ do cấu hình phiên bản mới đổi; phạm vi này không thu lại đồng ý hàng loạt từ Khách hàng Hoạt động.

## 5. Thời hạn lưu dữ liệu

| Dữ liệu                                       | Thời hạn                   | Khi hết hạn                                                                                                                              |
| --------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Log ứng dụng                                  | 30 ngày                    | Tự xoá. Log đã che PII và chỉ ghi IP dạng HMAC ([05-auth-security.md](../architecture/05-auth-security.md) mục 8)                        |
| Lỗi gửi về Sentry                             | Theo gói Sentry đang dùng  | Bắt buộc bật data scrubbing để không gửi PII lên Sentry                                                                                  |
| Email đã gửi, thất bại hoặc đã huỷ (EmailLog) | 90 ngày                    | Xoá địa chỉ nhận và số tiền đã lưu, giữ bản ghi để thống kê ([07-async-events-jobs.md](../architecture/07-async-events-jobs.md) mục 3.2) |
| Sự kiện trong outbox                          | 90 ngày, khi đã xử lý xong | Xoá. Payload không chứa PII ([07-async-events-jobs.md](../architecture/07-async-events-jobs.md) mục 2)                                   |

**Việc còn mở [Cần xác minh trước go-live]**: thông báo thô của Cổng thanh toán và hãng vận chuyển (`raw_payload`), dữ liệu gửi GHN khi tạo Vận đơn (`creation_input`) và địa chỉ trên Đơn hàng hiện chỉ bị ẩn danh khi có Yêu cầu xoá dữ liệu. Thời hạn lưu của chúng phụ thuộc yêu cầu kế toán và thuế, nên phải do pháp chế hoặc kế toán chốt, không do kỹ sư tự chọn.

## 6. Điều kiện go-live

Các mục **[Cần xác minh trước go-live]** ở trên được gom thành danh sách kiểm tra trước khi mở bán thật. Không mục nào chặn việc viết code ở các mốc M0–M7 (roadmap trong [`docs/supporting/plan/`](../../supporting/plan/README.md)).

- [ ] Pháp chế xác nhận các yêu cầu ở mục 2 theo Luật Bảo vệ dữ liệu cá nhân 2025: thời hạn xử lý Yêu cầu xoá dữ liệu (CMP-06), thời hạn thông báo sự cố (CMP-09), hồ sơ chuyển dữ liệu ra nước ngoài (CMP-08).
- [ ] Kế toán xác nhận cách xuất hoá đơn điện tử theo Nghị định 70/2025/NĐ-CP (mục 3), và việc mọi giá đã gồm VAT, không tách thuế trên Đơn hàng (BR-PRC-07).
- [ ] Pháp chế xác nhận ngoại lệ Đổi trả cho hàng lỗi hoặc giao sai, kể cả hàng giảm trên 50%, đáp ứng Luật Bảo vệ quyền lợi người tiêu dùng 2023 (BR-RET-03).
- [ ] Hoàn tất thông báo website với Bộ Công Thương theo văn bản hiện hành (mục 4).
- [ ] Pháp chế hoặc kế toán chốt thời hạn lưu `raw_payload`, `creation_input` và địa chỉ trên Đơn hàng (mục 5).
