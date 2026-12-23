# Thời trang online (B2C)

Cửa hàng thời trang bán lẻ trực tuyến trong nước. Người mua đặt Biến thể size × màu, thanh toán COD hoặc online, giao qua GHN; nhân sự nội bộ vận hành qua back-office. Thuật ngữ dưới đây là ngôn ngữ chuẩn cho `docs/canonical/business/`, `docs/canonical/architecture/`, `docs/canonical/adr/` và tên trong code.

## Định danh & phân quyền

**Người mua** (`Buyer`):
Người đặt đơn trên storefront. Từ [ADR 0027](docs/canonical/adr/0027-customer-account-required-to-buy.md), mọi Người mua là Khách hàng đã đăng nhập; "Người mua" dùng khi nói về vai trò mua hàng, "Khách hàng" khi nói về Tài khoản.
_Tránh_: user, khách (chung chung), client

**Khách vãng lai** (`Guest`):
Đã bỏ theo [ADR 0027](docs/canonical/adr/0027-customer-account-required-to-buy.md): không còn mua hàng không cần Tài khoản. Người chưa đăng nhập storefront chỉ xem, tìm và lọc Sản phẩm. Giữ mục này để đọc được tài liệu và code cũ; không dùng cho tính năng mới.
_Tránh_: anonymous user, khách lẻ

**Người chưa đăng nhập** (`Visitor`):
Người dùng storefront chưa đăng nhập; chỉ xem, tìm và lọc Sản phẩm (ADR 0027).
_Tránh_: Khách vãng lai, guest

**Khách hàng** (`Customer`):
Người mua có Tài khoản đã đăng ký.
_Tránh_: member, thành viên

**Quản lý shop** (`Staff`):
Người nội bộ vận hành shop hằng ngày trên back-office: xử lý đơn, tồn kho, Đổi trả và Hoàn tiền. Có Tài khoản nhờ Lời mời của Admin.
_Tránh_: nhân viên (chung chung), ORDER_STAFF, operator

**Admin** (`Admin`):
Người nội bộ duy nhất có mọi Quyền: quản lý cấu hình, danh mục hàng hoá, Voucher và Tài khoản Quản lý shop. Hệ thống luôn có đúng một Admin.
_Tránh_: admin master, MASTER_ADMIN, superadmin, quản lý tổng

_Ghi chú_: Khách hàng, Quản lý shop, Admin là ba loại Tài khoản. Quản lý shop và Admin đồng thời là hai Vai trò; Khách hàng không phải Vai trò. Tài liệu viết trước khi chốt tên này vẫn ghi "Staff", nghĩa là Quản lý shop.

**Storefront** (`Storefront`):
Bề mặt công khai nơi Người mua xem hàng, quản lý Giỏ hàng và đặt đơn.
_Tránh_: client site, frontend, shop

**Back-office** (`BackOffice`):
Bề mặt nội bộ nơi Quản lý shop và Admin vận hành cửa hàng; ai thao tác được gì do Vai trò quyết định, không do bề mặt.
_Tránh_: admin site, Admin CMS (khi muốn nói bề mặt, không phải Vai trò Admin)

**Tài khoản** (`Account`):
Danh tính đăng nhập gắn với đúng một email, thuộc một trong ba loại: Khách hàng, Quản lý shop hoặc Admin.
_Tránh_: user (khi nói về nghiệp vụ), profile

**Tài khoản nội bộ** (`InternalAccount`):
Tài khoản Quản lý shop hoặc Admin; không dùng để mua hàng và không đăng nhập storefront được.
_Tránh_: tài khoản quản trị, back-office user

**Quyền** (`Permission`):
Một hành động cụ thể trên back-office mà hệ thống cho phép hoặc từ chối. Mỗi Vai trò có một tập Quyền cố định, chỉ thay đổi khi phát hành phiên bản mới.
_Tránh_: scope, privilege, quyền hạn (chung chung)

**Vai trò** (`Role`):
Một trong hai tập Quyền cố định của Tài khoản nội bộ: Admin hoặc Quản lý shop. Mỗi Tài khoản nội bộ có đúng một Vai trò; không ai tạo, sửa hay xoá Vai trò.
_Tránh_: role (khi nói về loại Tài khoản), nhóm quyền, user group, vai trò tuỳ biến

**Trạng thái Tài khoản** (`AccountStatus`):
Chờ kích hoạt (đã tạo, chưa đặt mật khẩu), Hoạt động, Vô hiệu hoá (bị khoá: Tài khoản Quản lý shop do Admin khoá, Tài khoản Khách hàng do Quản lý shop hoặc Admin khoá) hoặc Đã ẩn danh (sau Yêu cầu xoá dữ liệu, không quay lại được). Chỉ Tài khoản Hoạt động mới đăng nhập được. Tài khoản Admin luôn Hoạt động.
_Tránh_: pending user, inactive, banned, bị chặn (khi muốn nói Vô hiệu hoá)

**Lần khoá**:
Một lần Tài khoản bị chuyển sang Vô hiệu hoá: ai khoá, lúc nào, lý do (bắt buộc với Tài khoản Khách hàng). Không phải khoá tạm sau nhiều lần đăng nhập sai; cơ chế đó đã bỏ (BR-AUTH-07).
_Tránh_: khoá đăng nhập, lockout, ban

**Link kích hoạt** (`ActivationLink`):
Link dùng một lần gửi tới email Khách hàng vừa đăng ký; mở link và đặt mật khẩu thì Tài khoản chuyển sang Hoạt động và email được coi là đã xác thực.
_Tránh_: mã xác thực, OTP, verify token

**Lời mời** (`Invitation`):
Link dùng một lần do Admin gửi tới email của một Quản lý shop mới; mở link và đặt mật khẩu thì Tài khoản chuyển sang Hoạt động. Lời mời có trạng thái Đang chờ, Đã chấp nhận hoặc Hết hạn.
_Tránh_: Link kích hoạt (khi nói về Tài khoản nội bộ), invite code

**Phiên đăng nhập** (`Session`):
Khoảng thời gian một thiết bị được coi là đã đăng nhập vào một Tài khoản, từ lúc đăng nhập tới lúc đăng xuất, hết hạn hoặc bị thu hồi.
_Tránh_: token (khi nói về nghiệp vụ), login

## Danh mục hàng hoá

**Danh mục** (`Category`):
Nhóm phân loại **Sản phẩm** theo loại hàng, xếp thành cây nhiều cấp; mỗi **Sản phẩm** thuộc một **Danh mục lá**.
_Tránh_: collection, nhóm hàng

**Danh mục lá** (`LeafCategory`):
**Danh mục** không có **Danh mục** con, nơi **Sản phẩm** được gán trực tiếp.
_Tránh_: nhánh cuối (khi nói về nơi gán Sản phẩm)

**Nhóm giới thiệu** (`ProductCollection`):
Tập hợp **Sản phẩm** được giới thiệu chung, như Luxury hoặc Hàng mới, độc lập với **Danh mục** phân loại chính. Một **Sản phẩm** có thể thuộc nhiều **Nhóm giới thiệu**.
_Tránh_: Danh mục (khi nói về nhóm giới thiệu)

**Tên gốc Danh mục** (`CategorySourceName`):
Tên tiếng Việt do người quản trị nhập, làm nguồn để dịch tên Danh mục sang các ngôn ngữ cửa hàng hỗ trợ.
_Tránh_: key i18n (khi nói về tên Danh mục)

**Bản dịch tên Danh mục** (`CategoryNameTranslation`):
Tên của cùng một Danh mục trong một ngôn ngữ khác, được tự dịch và có thể được người quản trị sửa lại. Bản đã sửa tay được giữ khi tên gốc thay đổi và cần được rà soát.
_Tránh_: Danh mục mới (khi chỉ khác ngôn ngữ)

**Sản phẩm** (`Product`):
Một mẫu hàng có tên, mô tả, ảnh và một hoặc hai Phương thức bán; không được mua trực tiếp.
_Tránh_: item, mặt hàng, SKU

**Giới tính** (`Gender`):
Đối tượng mặc của Sản phẩm: Nam, Nữ, Trẻ em hoặc Unisex. Là thuộc tính để lọc, không phải Danh mục.
_Tránh_: đối tượng, giới (khi nói về Danh mục)

**Biến thể** (`Variant`):
Tổ hợp duy nhất size × màu của một Sản phẩm bán Hàng có sẵn; là thứ Người mua thực sự mua và có giá, tồn kho riêng.
_Tránh_: product variant (dài), option, mẫu

**SKU** (`Sku`):
Mã định danh duy nhất toàn hệ thống của một Biến thể, không đổi sau khi đã có đơn.
_Tránh_: mã sản phẩm, product code

**Danh sách size** (`Size`):
Bộ size dùng chung do Admin quản lý, có thứ tự hiển thị; `FREESIZE` cho Sản phẩm không có size.
_Tránh_: kích cỡ tự do

**Bảng màu** (`Color`):
Bộ màu dùng chung do Admin quản lý, mỗi màu có mã, tên và mã hex.
_Tránh_: màu tự nhập

**Phương thức bán** (`Offering`):
Cách một Sản phẩm được bán: Hàng có sẵn hoặc May đo. Một Sản phẩm bật một hoặc cả hai.
_Tránh_: offer, kênh bán

**Hàng có sẵn** (`ReadyToWear`):
Phương thức bán theo size và màu xác định, qua Biến thể có giá và tồn kho.
_Tránh_: may đo (khi nói về hàng có sẵn), hàng may sẵn

**May đo** (`Bespoke`):
Phương thức bán làm trang phục riêng: thợ cắt rập riêng theo Số đo và các lựa chọn đã thống nhất, qua các lần thử. Người mua bắt đầu bằng Yêu cầu tư vấn; không mua qua web.
_Tránh_: made-to-measure, sửa từ size chuẩn

**Giá từ** (`PriceFrom`):
Mức giá thấp nhất cửa hàng công bố cho một mẫu May đo; giá chính xác báo khi tư vấn.
_Tránh_: giá bán, giá khởi điểm (khi nói về May đo)

**Loại trang phục** (`GarmentType`):
Loại món của Sản phẩm vest: Áo vest, Quần âu, Gile, Sơ mi hoặc Bộ vest. Không phải Danh mục.
_Tránh_: loại sản phẩm, category (khi nói về loại trang phục)

**Bộ vest** (`Suit`):
Áo vest và Quần âu cùng một loại vải, Gile là món thêm. Từng món vẫn bán riêng được.
_Tránh_: suit (trong văn bản tiếng Việt), com-lê

**Áo vest** (`Jacket`):
Áo khoác có ve mặc ngoài trong Bộ vest; bán hoặc may riêng được.
_Tránh_: vest (khi chỉ nói về cái áo), blazer

**Quần âu** (`Trousers`):
Quần đi cùng Bộ vest; bán Hàng có sẵn hoặc May đo.
_Tránh_: quần tây

**Gile** (`Waistcoat`):
Áo không tay mặc giữa sơ mi và Áo vest; món thêm của Bộ vest hoặc bán, may riêng.
_Tránh_: áo ghi-lê, waistcoat (trong văn bản tiếng Việt)

**Phom** (`Fit`):
Độ rộng tổng thể của trang phục so với cơ thể: Ôm, Vừa hoặc Rộng.
_Tránh_: fit, dáng (khi nói về độ rộng), size

**Bảng số đo** (`SizeChart`):
Số đo cơ thể tham chiếu cho từng size Hàng có sẵn, theo Loại trang phục và Giới tính.
_Tránh_: size guide, bảng size

**Vải** (`Fabric`):
Một loại vải trong danh mục của cửa hàng, Người mua chọn khi May đo.
_Tránh_: chất liệu (khi nói về một vải cụ thể), material

**Kiểu ve** (`LapelStyle`):
Kiểu ve áo mà Người mua chọn khi May đo Áo vest hoặc Bộ vest.
_Tránh_: lapel

**Kiểu cổ** (`CollarStyle`):
Kiểu cổ áo mà Người mua chọn khi May đo Sơ mi.
_Tránh_: collar

**Số đo** (`Measurements`):
Kích thước cơ thể của một Người mua do thợ của cửa hàng đo, dùng để cắt rập May đo.
_Tránh_: size (size chỉ dùng cho Hàng có sẵn)

**Đang bán / Nháp / Ngừng bán** (`active` / `draft` / `archived`):
Trạng thái hiển thị của Sản phẩm; chỉ Đang bán hiển thị trên storefront.
_Tránh_: xoá (khi ý là ngừng bán), inactive, hidden

**Tệp ảnh** (`Media`):
Ảnh đã tải lên kho lưu trữ, có thể chưa gắn hoặc đã gắn vào một Sản phẩm theo màu.
_Tránh_: asset, file, upload (khi nói về bản ghi)

## Giá & khuyến mãi

**Giá bán** (`Price`):
Giá niêm yết của một Biến thể, số nguyên VND.
_Tránh_: giá gốc, list price

**Giá khuyến mãi** (`SalePrice`):
Giá thấp hơn Giá bán, gắn với một Biến thể trong một khoảng thời gian.
_Tránh_: flash sale, giá sale, discount price

**Giá áp dụng** (`EffectivePrice`):
Giá khuyến mãi nếu đang hiệu lực, ngược lại là Giá bán.
_Tránh_: giá hiện tại, giá cuối

**Mức giảm** (`DiscountRate`):
Tỷ lệ giảm của Giá khuyến mãi so với Giá bán; quyết định quyền Đổi trả.
_Tránh_: % sale

**Voucher** (`Voucher`):
Mã giảm giá áp lên Tạm tính của một Đơn hàng, theo % hoặc số tiền cố định; mỗi đơn tối đa một Voucher.
_Tránh_: coupon, promotion, mã khuyến mãi

**Lượt dùng Voucher** (`VoucherUsage`):
Một lần một Voucher được tính cho một đơn, đếm theo Tài khoản hoặc số điện thoại.
_Tránh_: redemption

## Giỏ hàng

**Giỏ hàng** (`Cart`):
Danh sách Biến thể Người mua định mua, lưu ở server, mỗi Tài khoản Khách hàng một giỏ; chỉ Khách hàng đã đăng nhập mới có (BR-CRT-01). Không Giữ hàng.
_Tránh_: basket, bag

**Gộp giỏ** (`CartMerge`):
Đã bỏ theo [ADR 0027](docs/canonical/adr/0027-customer-account-required-to-buy.md). Trước đây là việc dồn Giỏ hàng vãng lai vào Giỏ hàng của Tài khoản khi Khách vãng lai đăng nhập.
_Tránh_: sync giỏ

## Tồn kho

**Kho** (`Warehouse`):
Nơi chứa hàng thực tế; MVP có đúng một Kho.
_Tránh_: location, chi nhánh

**Tồn kho** (`Stock`):
Số lượng của một Biến thể tại một Kho chưa bị trừ cho đơn nào.
_Tránh_: inventory (chung chung), quantity, số lượng

**Giữ hàng** (`Reservation`):
Phần Tồn kho được giữ có thời hạn 15 phút cho một đơn thanh toán online đang chờ tiền.
_Tránh_: hold, reserved quantity, tạm giữ

**Số lượng bán được** (`AvailableQuantity`):
Tồn kho trừ tổng Giữ hàng còn hiệu lực; không bao giờ âm.
_Tránh_: available stock, còn hàng

**Hàng chờ xuất** (`AwaitingDispatch`):
Hàng đã bán (đã trừ Tồn kho) nhưng chưa Bàn giao, theo dõi theo Mã đơn.
_Tránh_: hàng đã đặt, pending shipment, allocated

**Hàng trên kệ** (`OnShelf`):
Tổng hàng đang nằm trong Kho, bằng Tồn kho cộng Hàng chờ xuất.
_Tránh_: tồn thực tế, physical stock

**Kiểm kê** (`StockCount`):
Việc Quản lý shop nhập số đếm thực tế của một Biến thể để điều chỉnh Tồn kho theo chênh lệch với Hàng trên kệ.
_Tránh_: stocktake, audit kho

**Điều chỉnh tồn kho** (`StockAdjustment`):
Một thay đổi Tồn kho thủ công có lý do (nhập kho, hàng lỗi, hàng mẫu, kiểm kê).
_Tránh_: sửa tồn

## Đơn hàng & checkout

**Tính thử** (`Quote`):
Bản tính có hạn của dòng, giá, Voucher, Phí ship và tổng mà Người mua xác nhận trước khi đặt; không Giữ hàng, không cam kết giá.
_Tránh_: preview, cart summary, báo giá

**Đơn hàng** (`Order`):
Cam kết mua của một Người mua, có Mã đơn, Dòng đơn hàng, địa chỉ giao và một phương thức thanh toán.
_Tránh_: purchase, transaction, giao dịch

**Đơn hàng lịch sử chưa gắn Tài khoản** (`LegacyUnlinkedOrder`):
Đơn hàng được tạo trước khi hệ thống bắt buộc đăng nhập để mua; đơn được giữ nguyên chủ thể chưa xác định và không tự gắn vào Tài khoản nào.
_Tránh_: Đơn hàng vãng lai mới

**Mã đơn** (`OrderCode`):
Mã công khai, ngẫu nhiên, không đoán được của Đơn hàng, dạng `FS<YYMM>-XXXXXX`.
_Tránh_: order id, số đơn

**Dòng đơn hàng** (`OrderLine`):
Một Biến thể và số lượng trong một Đơn hàng, kèm bản chụp tên, SKU, đơn giá, mức giảm và phần Voucher phân bổ lúc đặt.
_Tránh_: order item, line item

**Tạm tính** (`Subtotal`):
Tổng Giá áp dụng × số lượng của mọi Dòng đơn hàng, trước Voucher và Phí ship.
_Tránh_: tổng hàng, item total

**Phí ship** (`ShippingFee`):
Khoản Người mua trả cho giao hàng, lấy từ GHN hoặc Phí ship dự phòng, có thể được miễn theo Ngưỡng miễn phí ship.
_Tránh_: cước vận chuyển (đó là khoản cửa hàng trả GHN), delivery fee

**Tổng tiền đơn** (`OrderTotal`):
Tạm tính − giảm giá Voucher + Phí ship; luôn > 0.
_Tránh_: grand total, thành tiền

**Hạn mức COD** (`CodLimit`):
Giá trị đơn tối đa được chọn COD; vượt thì phải thanh toán online.
_Tránh_: COD cap

**Huỷ đơn** (`Cancellation`):
Chấm dứt cả Đơn hàng trước khi giao xong; không huỷ từng Dòng đơn hàng.
_Tránh_: partial cancel, void

**Hoàn tất** (`Completed`):
Trạng thái cuối của đơn đã giao quá 7 ngày và không còn Đổi trả đang mở; mốc chốt Doanh thu.
_Tránh_: done, closed, đã giao (khác nghĩa)

## Thanh toán & hoàn tiền

**Phương thức thanh toán** (`PaymentMethod`):
COD hoặc online, chốt khi đặt đơn.
_Tránh_: payment type

**Cổng thanh toán** (`PaymentGateway`):
Bên trung gian thu tiền online: VNPay hoặc MoMo.
_Tránh_: payment provider, PSP

**Thanh toán** (`Payment`):
Một lần Người mua trả tiền cho đơn qua một Cổng thanh toán, hoặc khoản thu COD của đơn.
_Tránh_: payment attempt, transaction

**Khoản thu COD** (`CodCollection`):
Số tiền shop chờ thu khi giao một đơn COD, bằng Tổng tiền đơn; mỗi đơn COD một khoản, tạo lúc đặt đơn, chuyển sang đã thu khi giao thành công hoặc đã huỷ khi đơn bị huỷ.
_Tránh_: COD payment, công nợ COD

**IPN** (`Ipn`):
Thông báo server-to-server từ Cổng thanh toán về kết quả một Thanh toán; là một trong hai nguồn xác nhận tiền về.
_Tránh_: callback, return URL, webhook (khi nói về Cổng thanh toán)

**Đối soát** (`Reconciliation`):
Việc định kỳ hỏi lại Cổng thanh toán hoặc GHN để chốt trạng thái còn treo.
_Tránh_: sync, polling

**Hoàn tiền** (`Refund`):
Việc trả lại tiền cho Người mua, gắn với đúng một Thanh toán đã nhận tiền; MVP do Quản lý shop thực hiện thủ công rồi ghi nhận.
_Tránh_: chargeback, trả tiền

**Yêu cầu Hoàn tiền** (`RefundRequest`):
Nghĩa vụ hoàn tiền đã phát sinh nhưng chưa được ghi nhận là đã hoàn.
_Tránh_: refund pending

**Cờ cần xử lý** (`Flag`):
Dấu hiệu gắn lên đơn báo Quản lý shop phải can thiệp (tiền sai, tiền về muộn, phí ship dự phòng, Vận đơn lỗi…).
_Tránh_: alert, cảnh báo, issue

## Đổi trả

**Đổi trả** (`Return`):
Yêu cầu trả lại hàng sau khi Đã giao, trong 7 ngày; "đổi" được xử lý như trả hàng cộng đơn mới.
_Tránh_: RMA, exchange, hoàn hàng (khác nghĩa)

**Lý do Đổi trả** (`ReturnReason`):
Lý do bắt buộc của một Đổi trả: hàng lỗi (`defective`), giao sai (`wrong_item`) hoặc theo nhu cầu (`changed_mind`); quyết định quyền Đổi trả hàng giảm sâu và ai chịu phí ship gửi trả.
_Tránh_: return type, loại đổi trả

**Chấp nhận / Từ chối** (`Accepted` / `Rejected`):
Kết quả Quản lý shop xét Đổi trả theo từng dòng; Chấp nhận khi có ít nhất một sản phẩm được nhận.
_Tránh_: approve, duyệt

## Vận chuyển

**Vận đơn** (`Shipment`):
Đơn giao hàng tạo ở GHN cho một Đơn hàng.
_Tránh_: tracking, delivery order

**Bàn giao** (`Handover`):
Việc Quản lý shop giao gói hàng cho GHN, kích hoạt tạo Vận đơn.
_Tránh_: dispatch, xuất kho

**Hoàn hàng** (`ReturnedToSender`):
Giao thất bại và GHN trả hàng về Kho; khác với Đổi trả.
_Tránh_: return, trả hàng

**Phí ship dự phòng** (`FallbackShippingFee`):
Phí ship cố định dùng khi không lấy được phí từ GHN.
_Tránh_: phí mặc định

**Ngưỡng miễn phí ship** (`FreeShippingThreshold`):
Mức Tạm tính sau Voucher mà từ đó đơn được miễn Phí ship.
_Tránh_: freeship

**Thu hộ** (`CodAmount`):
Số tiền GHN thu của Người mua khi giao đơn COD, bằng Tổng tiền đơn.
_Tránh_: COD (khi ý là số tiền)

## Thông báo

**Thông báo** (`Notification`):
Tin hệ thống gửi cho Người mua về Đơn hàng hoặc Hoàn tiền của họ; MVP chỉ có một kênh là Email giao dịch.
_Tránh_: alert (đó là Cờ cần xử lý cho Quản lý shop), push, tin nhắn marketing

**Email giao dịch** (`TransactionalEmail`):
Thông báo gửi qua email khi đơn đổi trạng thái hoặc Hoàn tiền được ghi nhận, theo ngôn ngữ đã chọn.
_Tránh_: marketing email, newsletter

## Doanh thu

**Doanh thu** (`Revenue`):
Tổng tiền đơn của các đơn Hoàn tất trừ Hoàn tiền của Đổi trả, ghi vào ngày Hoàn tất.
_Tránh_: doanh số, GMV, sales

## Dữ liệu cá nhân

**Đồng ý xử lý dữ liệu** (`Consent`):
Sự chấp thuận của Người mua cho việc xử lý dữ liệu cá nhân, ghi lại lúc thu thập.
_Tránh_: accept terms

**Bằng chứng đồng ý** (`ConsentEvidence`):
Bản ghi một lần **Người mua** đồng ý hoặc rút đồng ý, gắn với mục đích, phiên bản chính sách đang hiệu lực lúc ghi, thời điểm và kênh thu thập. Việc nhập email của một **Tài khoản** đã có vào form đăng ký không phải bằng chứng chủ **Tài khoản** đó đã đồng ý.
_Tránh_: cờ đã đồng ý, checkbox (khi nói về bằng chứng)

**Đồng ý email marketing** (`MarketingConsent`):
Lựa chọn riêng, tự nguyện của **Người mua** về email tiếp thị; không phải đồng ý xử lý dữ liệu để thực hiện đơn hàng và có thể thay đổi hoặc rút lại trong cài đặt Tài khoản.
_Tránh_: đồng ý giao dịch, gộp với đồng ý xử lý dữ liệu

**Yêu cầu xoá dữ liệu** (`ErasureRequest`):
Yêu cầu của Người mua xoá hoặc ẩn danh dữ liệu cá nhân, trong giới hạn nghĩa vụ lưu trữ pháp lý. Trạng thái: Chờ xác minh (chỉ yêu cầu qua kênh hỗ trợ), Chờ, Đang xử lý, Hoàn tất, Từ chối (xác minh thất bại, CMP-05.8).
_Tránh_: delete account

**Lịch sử truy cập dữ liệu cá nhân** (`DataAccessLog`):
Bản ghi mỗi lần Quản lý shop hoặc Admin xem dữ liệu cá nhân của **Người mua** trên back-office: mở chi tiết Khách hàng, mở chi tiết Đơn hàng, tìm theo số điện thoại (chỉ lưu HMAC của số). Mở danh sách thì không ghi (CMP-07). Khác audit log, vốn chỉ ghi thao tác **ghi**.
_Tránh_: audit log (khi nói về lượt xem), access log (log HTTP)

**Ẩn danh hoá** (`Anonymization`):
Thay dữ liệu định danh bằng giá trị không truy ngược được, giữ bản ghi cho thống kê và nghĩa vụ kế toán.
_Tránh_: soft delete, xoá mềm
