# 03. User stories

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Chỉ gồm phạm vi **MVP**.
> Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md). Việc ghi cho Quản lý shop thì Admin cũng làm được (Admin có mọi Quyền của Quản lý shop, [02](./02-actors-permissions.md) mục 1).
> Mỗi tiêu chí nghiệm thu (AC) là một câu điều kiện → kết quả kiểm chứng được; AC cần dữ liệu đầu vào cụ thể viết theo dạng _Cho trước / Khi / Thì_. AC tham chiếu tới quy tắc `BR-xxx` trong [04-business-rules.md](./04-business-rules.md) thay vì chép lại quy tắc.
> Story hoặc AC ghi **Bỏ** là đã rút khỏi phạm vi theo ADR được dẫn; mã giữ lại để tra cứu và không dùng lại.
> Độ ưu tiên: **P1** bắt buộc cho MVP. **P2** cũng thuộc MVP; chỉ được bỏ một story P2 khỏi đợt phát hành khi có ngoại lệ được duyệt, ghi rõ người chịu trách nhiệm, rủi ro và cách giảm thiểu.

## Danh sách epic

| Epic | Tên                          | Vai trò chính                    |
| ---- | ---------------------------- | -------------------------------- |
| E1   | Duyệt và tìm kiếm Sản phẩm   | Người chưa đăng nhập, Khách hàng |
| E2   | Giỏ hàng                     | Khách hàng                       |
| E3   | Checkout và thanh toán       | Khách hàng                       |
| E4   | Theo dõi và huỷ đơn          | Khách hàng                       |
| E5   | Tài khoản Khách hàng         | Khách hàng                       |
| E6   | Xử lý Đơn hàng               | Quản lý shop                     |
| E7   | Tồn kho                      | Quản lý shop                     |
| E8   | Quản lý Sản phẩm và Danh mục | Admin                            |
| E9   | Khuyến mãi                   | Admin                            |
| E10  | Quản trị hệ thống            | Admin                            |
| E11  | Dữ liệu cá nhân              | Khách hàng, Quản lý shop         |
| E12  | Đăng nhập back-office        | Quản lý shop, Admin              |
| E13  | Quản lý Khách hàng           | Quản lý shop, Admin              |

---

## E1. Duyệt và tìm kiếm Sản phẩm

### US-101 · Xem danh sách Sản phẩm theo danh mục · P1

**Là** Người mua, **tôi muốn** xem Sản phẩm theo danh mục **để** tìm món mình cần.

- AC1: Cho trước danh mục "Áo thun" có 30 Sản phẩm `active`, khi Người mua mở danh mục, thì thấy danh sách có phân trang, mỗi Sản phẩm hiện ảnh, tên, Giá áp dụng thấp nhất trong các Biến thể (BR-PRC-03) và Giá bán nếu đang có Giá khuyến mãi.
- AC2: Sản phẩm `draft` hoặc `archived` không xuất hiện (BR-CAT-07).
- AC3: Sản phẩm hết hàng mọi Biến thể vẫn hiện, kèm nhãn "Hết hàng" (BR-CAT-08).
- AC4: Sản phẩm chỉ có May đo hiện "Giá từ" thay cho Giá áp dụng (BR-CAT-21, BR-CAT-27).

### US-102 · Lọc và sắp xếp · P1

**Là** Người mua, **tôi muốn** lọc theo giới tính, size, màu, khoảng giá và sắp xếp **để** thu hẹp kết quả.

- AC1: Khi chọn size M và màu Trắng, thì chỉ hiện Sản phẩm có **ít nhất một Biến thể** size M màu Trắng còn hàng. Size và màu lọc theo mã trong danh sách size và bảng màu dùng chung (BR-CAT-11).
- AC2: Sắp xếp được theo: mới nhất, giá tăng dần, giá giảm dần, bán chạy (BR-CAT-12).
- AC3: Lọc theo giá dùng Giá áp dụng (đã tính Giá khuyến mãi).
- AC4: Bộ lọc size chỉ hiện các size có trong kết quả hiện tại, theo thứ tự hiển thị của danh sách size.
- AC5: Lọc theo giới tính Nam hoặc Nữ hiện cả Sản phẩm Unisex (BR-CAT-14).
- AC6: Lọc size hoặc màu loại Sản phẩm chỉ có May đo; lọc và sắp xếp theo giá dùng Giá từ cho chúng (BR-CAT-27).

### US-103 · Tìm kiếm theo tên · P1

**Là** Người mua, **tôi muốn** gõ tên Sản phẩm **để** tìm nhanh.

- AC1: Gõ "ao thun", "áo thun" hoặc "ÁO THUN" cho cùng kết quả; bỏ khoảng trắng đầu/cuối từ khoá (BR-CAT-13).
- AC2: Gõ một phần tên, ví dụ "basic", vẫn ra Sản phẩm "Áo thun Basic cổ tròn".
- AC3: Không có kết quả thì API trả danh sách rỗng, không phải lỗi; storefront hiện thông báo không có kết quả và liên kết tới các danh mục cấp 1 đang hiển thị, lấy từ API danh mục (BR-CAT-18).
- AC4: Khớp chuỗi con liên tiếp: "ao thun" khớp "Áo thun Basic cổ tròn"; "ao thnu" hoặc "thun ao" không khớp tên này. MVP không tự sửa lỗi gõ hoặc tìm gần đúng (BR-CAT-13).
- AC5: Từ khoá rỗng hoặc chỉ có khoảng trắng cho kết quả như không tìm kiếm. Kết quả vẫn áp dụng trạng thái hiển thị, các bộ lọc và cách sắp xếp của US-101, US-102.

### US-104 · Xem chi tiết Sản phẩm · P1

**Là** Người mua, **tôi muốn** xem chi tiết và chọn size, màu **để** quyết định mua.

- AC1: Chọn màu thì đổi bộ ảnh theo màu (BR-CAT-05).
- AC2: Chọn size × màu thì hiện đúng giá, SKU và trạng thái còn hàng của Biến thể đó.
- AC3: Tổ hợp size × màu không tồn tại hoặc hết hàng thì không chọn được để thêm vào giỏ.
- AC4: Sản phẩm bật May đo hiện Giá từ và các tuỳ chọn May đo của nó (BR-CAT-21, BR-CAT-25).
- AC5: Với Bộ vest có Hàng có sẵn, Người mua chọn size từng món; thêm vào giỏ tạo một dòng cho mỗi Biến thể đã chọn, giá bằng tổng (BR-CAT-26).

---

## E2. Giỏ hàng

### US-201 · Thêm vào giỏ · P1

- AC1: Cho trước Biến thể có Số lượng bán được là 3, khi Người mua thêm 2, thì giỏ có 2. Thêm tiếp 2 thì bị từ chối, Người mua được báo tối đa là 3 và giỏ vẫn có 2 (BR-CRT-06).
- AC2: Không vượt quá 10 cho mỗi Biến thể (BR-CRT-05).
- AC3: Thêm vào giỏ không làm giảm Số lượng bán được (BR-INV-03).
- AC4: Biến thể có Số lượng bán được bằng 0 thì không thêm vào giỏ được (BR-CRT-06).
- AC5: Người chưa đăng nhập bấm thêm vào giỏ thì được chuyển tới đăng nhập hoặc đăng ký; giỏ không được tạo (BR-CRT-01).

### US-202 · Xem và sửa giỏ · P1

- AC1: Giỏ hiện giá **hiện tại** của từng Biến thể. Nếu giá đã đổi so với lúc thêm, hiện thông báo (BR-CRT-04).
- AC2: Biến thể đã hết hàng hoặc bị `archived` được đánh dấu và không cho checkout cho tới khi Người mua xoá khỏi giỏ.

### US-203 · Giữ giỏ cho Khách vãng lai · Bỏ

Bỏ theo [ADR 0027](../adr/0027-customer-account-required-to-buy.md): không còn Giỏ hàng vãng lai. Mã US-203 không dùng lại.

### US-204 · Gộp giỏ khi đăng nhập · Bỏ

Bỏ theo [ADR 0027](../adr/0027-customer-account-required-to-buy.md): không còn Giỏ hàng vãng lai để gộp. Mã US-204 không dùng lại.

---

## E3. Checkout và thanh toán

### US-301 · Checkout không cần tài khoản · Bỏ

Bỏ theo [ADR 0027](../adr/0027-customer-account-required-to-buy.md). Thông tin giao hàng bắt buộc chuyển sang US-302 AC3, AC4. Đồng ý xử lý dữ liệu chỉ xin khi đăng ký (CMP-01). Mã US-301 không dùng lại.

### US-302 · Checkout với tài khoản · P1

- AC1: Khách hàng chọn được địa chỉ từ sổ địa chỉ hoặc nhập địa chỉ mới (có tuỳ chọn lưu vào sổ).
- AC2: Thông tin liên hệ được điền sẵn từ hồ sơ.
- AC3: Bắt buộc có họ tên, số điện thoại, tỉnh/thành, phường/xã, địa chỉ chi tiết.
- AC4: Số điện thoại phải là số di động Việt Nam hợp lệ.
- AC5: Chỉ Khách hàng Hoạt động đang đăng nhập mới Tính thử và đặt đơn được; Người chưa đăng nhập được chuyển tới đăng nhập hoặc đăng ký (BR-ORD-12).

### US-303 · Xem phí ship · P1

- AC1: Khi Người mua chọn xong phường/xã, hệ thống hiện Phí ship lấy từ GHN (BR-SHP-01).
- AC2: Cho trước API GHN lỗi, thì hiện Phí ship dự phòng (mặc định 30.000đ) và Người mua vẫn đặt hàng được (BR-SHP-02).
- AC3: Tạm tính sau khi trừ Voucher đạt Ngưỡng miễn phí ship (mặc định 500.000đ) thì Phí ship = 0đ (BR-SHP-03).

### US-304 · Áp Voucher · P1

- AC1: Nhập `sale10` hay `SALE10` đều nhận (BR-VCH-09).
- AC2: Voucher hết hạn, hết lượt, chưa đủ giá trị đơn tối thiểu, hoặc Người mua đã dùng hết lượt của mình (đếm theo Tài khoản hoặc số điện thoại, BR-VCH-07) thì báo lý do cụ thể.
- AC3: Đã có một Voucher, nhập Voucher thứ hai thì Voucher mới **thay thế** Voucher cũ (BR-VCH-01).
- AC4: Voucher không giảm phí ship (BR-VCH-05).

### US-305 · Đặt đơn COD · P1

- AC1: Cho trước giỏ hợp lệ và tổng tiền ≤ hạn mức COD (mặc định 10.000.000đ), khi chọn COD và đặt hàng, thì đơn ở trạng thái Chờ xác nhận, Tồn kho bị trừ ngay (BR-INV-04), Người mua thấy Mã đơn.
- AC2: Tổng tiền vượt hạn mức COD thì không cho chọn COD (BR-PAY-06).
- AC3: Khách hàng nhận email "Đặt đơn thành công" (BR-NTF-01).

### US-306 · Thanh toán VNPay / MoMo · P1

- AC1: Khi chọn thanh toán online và đặt hàng, đơn ở Chờ thanh toán, hàng được Giữ 15 phút (BR-INV-05). Người mua chọn Cổng thanh toán VNPay hoặc MoMo rồi được chuyển sang trang của Cổng đó.
- AC2: Thanh toán thành công thì đơn chuyển sang Chờ xác nhận **chỉ khi** hệ thống nhận IPN hoặc Đối soát thành công, không dựa vào việc Người mua quay lại trang (BR-PAY-02).
- AC3: Người mua quay lại trang trước khi IPN tới thì thấy trạng thái "Đang xác nhận thanh toán" và trang tự cập nhật.
- AC4: Quá 15 phút chưa thanh toán thì đơn bị huỷ và hàng được giải phóng (T4).
- AC5: Thanh toán thất bại thì Người mua được thử lại, bằng cùng Cổng hoặc Cổng khác, nếu chưa tới phút thứ 7 kể từ khi đặt đơn (BR-PAY-01, BR-INV-05).
- AC6: Đơn online chưa thanh toán không nhận email "Đặt đơn thành công"; thanh toán thành công thì nhận email "Thanh toán thành công" (BR-NTF-01).

### US-307 · Hết hàng khi đặt đơn · P1

- AC1: Cho trước hai Người mua cùng đặt Biến thể cuối cùng, thì chỉ một đơn thành công; người còn lại được báo hết hàng và không có đơn nào được tạo cho người đó (BR-INV-06).

### US-308 · Giá thay đổi khi đặt đơn · P1

- AC1: Cho trước Người mua đã xem tổng 450.000đ ở bước tính thử, khi Giá khuyến mãi vừa hết hạn và tổng tính lại là 520.000đ, thì đơn **không** được tạo và Người mua thấy bảng tính mới để xác nhận lại (BR-ORD-07).
- AC2: Tương tự khi Voucher vừa hết lượt hoặc phí ship thay đổi.

---

## E4. Theo dõi và huỷ đơn

### US-401 · Khách vãng lai tra cứu đơn · Bỏ

Bỏ theo [ADR 0027](../adr/0027-customer-account-required-to-buy.md): mọi Đơn hàng thuộc một Tài khoản, Khách hàng xem đơn qua US-402. Mã US-401 không dùng lại.

### US-402 · Khách hàng xem lịch sử đơn · P1

- AC1: Danh sách đơn sắp xếp mới nhất trước, có lọc theo trạng thái.
- AC2: Chi tiết đơn hiện Dòng đơn hàng theo **bản chụp** lúc đặt (BR-ORD-02), mã vận đơn GHN khi có.

### US-403 · Khách tự huỷ đơn · P1

- AC1: Đơn ở Chờ thanh toán, Chờ xác nhận hoặc Đã xác nhận thì có nút huỷ.
- AC2: Đơn từ Đang đóng gói trở đi thì không có nút huỷ, hiển thị hướng dẫn liên hệ hotline.
- AC3: Huỷ đơn đã thanh toán online thì Người mua được báo tiền sẽ được hoàn về đúng Cổng thanh toán đã nhận tiền (BR-REF-01).

---

## E5. Tài khoản Khách hàng

Luồng và sơ đồ của epic này: [07-identity-access.md](./07-identity-access.md). Quy tắc chung: BR-AUTH-01 tới BR-AUTH-11.

### US-501 · Đăng ký và kích hoạt Tài khoản · P1

**Là** người chưa có Tài khoản, **tôi muốn** tạo Tài khoản bằng email **để** mua hàng, lưu sổ địa chỉ và xem lịch sử đơn.

- AC1: Form đăng ký có email, họ tên, checkbox đồng ý xử lý dữ liệu cá nhân không tick sẵn và liên kết tới chính sách bảo mật (CMP-01), cùng lựa chọn email marketing riêng, tự nguyện và không tick sẵn (CMP-03). Không có ô mật khẩu hoặc số điện thoại. Chỉ thiếu đồng ý xử lý dữ liệu mới chặn đăng ký.
- AC2: Cho trước email chưa thuộc Tài khoản nào, khi gửi form hợp lệ, thì hệ thống tạo Tài khoản Khách hàng ở trạng thái Chờ kích hoạt, lưu riêng bằng chứng xử lý dữ liệu và lựa chọn email marketing (CMP-02, CMP-03), rồi gửi Link kích hoạt (BR-AUTH-02) theo ngôn ngữ storefront đang dùng (BR-AUTH-10).
- AC3: Mọi lần đăng ký hợp lệ về định dạng nhận cùng một phản hồi "Kiểm tra email để kích hoạt tài khoản", dù email đã có Tài khoản hay chưa (BR-AUTH-01). Email thuộc Tài khoản Khách hàng Chờ kích hoạt thì gửi Link kích hoạt mới; email thuộc Tài khoản Hoạt động, Vô hiệu hoá hoặc Tài khoản nội bộ thì gửi cho chủ email thư báo "có người vừa thử đăng ký bằng email của bạn"; email của Tài khoản Đã ẩn danh thì không gửi gì (BR-AUTH-09). Không tạo Tài khoản mới và không đổi gì ở Tài khoản đã có.
- AC4: Mở Link kích hoạt còn hiệu lực thì vào trang đặt mật khẩu: nhập mật khẩu và nhập lại (BR-AUTH-03). Khách hàng Chờ kích hoạt thiếu Bằng chứng đồng ý phải xem chính sách và tick checkbox không tick sẵn ở bước này; chưa đồng ý thì link chưa bị dùng và Tài khoản chưa kích hoạt (BR-AUTH-11, ADR 0026). Đặt xong thì Tài khoản chuyển sang Hoạt động, email được coi là đã xác thực, và Khách hàng được đăng nhập luôn, không phải nhập lại.
- AC5: Link đã dùng, đã bị thay bằng link mới hoặc quá hạn thì báo "Link không còn hiệu lực", kèm nút gửi lại Link kích hoạt.
- AC6: Tài khoản Chờ kích hoạt đăng nhập bằng email + mật khẩu thì nhận lỗi chung như sai mật khẩu. Hệ thống không tự xoá Tài khoản Chờ kích hoạt.
- AC7: ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)): Không tạo đơn mới khi chưa đăng nhập và không gắn Đơn hàng lịch sử chưa gắn vào Tài khoản; yêu cầu hỗ trợ với hồ sơ lịch sử xử lý theo CMP-05.9.
- AC8: Bỏ ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)).

### US-502 · Đăng nhập bằng email hoặc Google · P1

- AC1: Tài khoản Khách hàng Hoạt động đăng nhập bằng email và mật khẩu đúng thì vào được. Sai email, sai mật khẩu, Tài khoản Chờ kích hoạt, Vô hiệu hoá hay Đã ẩn danh đều nhận cùng một lỗi "Email hoặc mật khẩu không đúng".
- AC2: Đăng nhập Google lần đầu bằng email chưa có Tài khoản thì tạo Tài khoản Khách hàng Hoạt động, email coi như đã xác thực, không cần đặt mật khẩu. Trước khi tạo, Người mua phải đồng ý xử lý dữ liệu cá nhân và có thể chọn riêng email marketing; lựa chọn marketing là tự nguyện, không tick sẵn và không ảnh hưởng việc đăng nhập (CMP-01, CMP-02, CMP-03).
- AC3: Đăng nhập Google bằng email của một Tài khoản Khách hàng đã có thì liên kết vào Tài khoản đó. Lần đăng nhập Google đầu tiên cho Tài khoản chưa có lựa chọn email marketing phải hỏi lựa chọn riêng, tự nguyện; câu trả lời không ảnh hưởng đăng nhập (US-509, CMP-03). Tài khoản Chờ kích hoạt thiếu Bằng chứng đồng ý phải bổ sung sau khi Google xác minh danh tính; chưa đồng ý thì chưa liên kết/kích hoạt hay đăng nhập. Đủ điều kiện thì chuyển Hoạt động, email đã xác thực, Link kích hoạt cũ hết hiệu lực (BR-AUTH-11, ADR 0026).
- AC4: Email thuộc Tài khoản nội bộ, Tài khoản Khách hàng Vô hiệu hoá, hoặc email của Tài khoản Đã ẩn danh (BR-AUTH-09) thì không đăng nhập storefront được, kể cả bằng Google; báo lỗi chung như AC1 (xem [02-actors-permissions.md](./02-actors-permissions.md) mục 1).
- AC5: Không khoá Tài khoản sau nhiều lần đăng nhập sai; hệ thống chỉ giới hạn số lần thử theo mạng (BR-AUTH-07).

### US-503 · Quên mật khẩu · P1

- AC1: Nhập email thì luôn hiện "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn" (BR-AUTH-01).
- AC2: Tài khoản Hoạt động nhận link đặt lại mật khẩu (BR-AUTH-04). Tài khoản Chờ kích hoạt nhận Link kích hoạt mới thay cho link đặt lại. Tài khoản Vô hiệu hoá hoặc Đã ẩn danh không nhận thư nào.
- AC3: Đặt lại mật khẩu thành công thì mọi Phiên đăng nhập cũ mất hiệu lực (BR-AUTH-06).
- AC4: Tài khoản chỉ đăng nhập bằng Google, chưa có mật khẩu, dùng luồng này để đặt mật khẩu lần đầu.

### US-504 · Sổ địa chỉ · P2

- AC1: Thêm, sửa, xoá địa chỉ; chọn một địa chỉ mặc định.

### US-505 · Chọn ngôn ngữ · P2

- AC1: Chọn vi hoặc en; email sau đó gửi theo ngôn ngữ đã chọn (BR-NTF-02).

### US-506 · Cập nhật hồ sơ · P2

- AC1: Khách hàng sửa được họ tên và số điện thoại (CMP-04).
- AC2: MVP không cho tự đổi email; muốn dùng email khác thì đăng ký Tài khoản mới.

### US-507 · Đổi mật khẩu · P2

**Là** Khách hàng, **tôi muốn** đổi mật khẩu khi đang đăng nhập **để** giữ Tài khoản an toàn.

- AC1: Nhập mật khẩu hiện tại và mật khẩu mới (BR-AUTH-03). Sai mật khẩu hiện tại thì không đổi.
- AC2: Đổi xong thì Phiên đăng nhập đang dùng được giữ, mọi Phiên đăng nhập khác mất hiệu lực (BR-AUTH-06).
- AC3: Tài khoản chưa có mật khẩu (chỉ đăng nhập Google) thì đặt mật khẩu qua US-503.
- AC4: Khách hàng, Quản lý shop và Admin dùng chung một chức năng đổi mật khẩu (US-1204).

### US-508 · Đăng xuất · P2

- AC1: Đăng xuất thì Phiên đăng nhập trên thiết bị đang dùng kết thúc. Giỏ hàng của Tài khoản vẫn giữ ở server.
- AC2: "Đăng xuất khỏi mọi thiết bị" thì mọi Phiên đăng nhập của Tài khoản kết thúc, kể cả thiết bị đang dùng.

### US-509 · Quản lý lựa chọn email marketing · P2

- AC1: Khi tạo Tài khoản bằng email hoặc lần đầu đăng nhập Google, Khách hàng có thể chọn riêng việc nhận email marketing; lựa chọn không tick sẵn, không bắt buộc và câu trả lời được lưu riêng (CMP-03).
- AC2: Khách hàng xem, thay đổi hoặc rút lựa chọn này trong cài đặt Tài khoản; mỗi thay đổi được lưu thành Bằng chứng đồng ý riêng (CMP-02, CMP-03).
- AC3: Checkout không hỏi lại và MVP không gửi email marketing.

---

## E6. Xử lý Đơn hàng (Quản lý shop)

### US-601 · Danh sách đơn cần xử lý · P1

- AC1: Lọc theo trạng thái, phương thức thanh toán, khoảng ngày; tìm theo mã đơn hoặc số điện thoại.
- AC2: Lọc được các đơn có Cờ cần xử lý, theo từng loại: phí ship dự phòng (BR-SHP-02), sai số tiền (BR-PAY-04), tiền về cho đơn không còn chờ thanh toán (BR-PAY-05), tạo Vận đơn thất bại (BR-SHP-05). Quản lý shop gỡ cờ khi xử lý xong.

### US-602 · Xác nhận và đóng gói · P1

- AC1: Quản lý shop chuyển Chờ xác nhận → Đã xác nhận → Đang đóng gói (T6, T8).
- AC2: Chọn nhiều đơn và xác nhận hàng loạt.
- AC3: Chi tiết đơn COD hiện số đơn Hoàn hàng trước đây của cùng số điện thoại (BR-ORD-11); hệ thống không tự chặn việc xác nhận.

### US-603 · Bàn giao vận chuyển · P1

- AC1: Quản lý shop bấm bàn giao cho một hoặc nhiều đơn Đang đóng gói; hệ thống tạo Vận đơn ở GHN ở chế độ chạy nền. Khi GHN tạo xong, đơn chuyển sang Đang giao và lưu mã Vận đơn (T10).
- AC2: Tạo Vận đơn thất bại thì đơn giữ nguyên Đang đóng gói, được gắn Cờ cần xử lý và Quản lý shop thấy lý do lỗi.
- AC3: Trong lúc Vận đơn đang được tạo, Quản lý shop không huỷ được đơn (xem [05-order-lifecycle.md](./05-order-lifecycle.md) mục 4.5).
- AC4: Sau khi tạo Vận đơn thất bại, Quản lý shop xử lý nguyên nhân rồi bàn giao lại thì hệ thống dùng lại Vận đơn đó và gửi lại yêu cầu tạo sang GHN (BR-SHP-05).

### US-604 · Quản lý shop huỷ đơn · P1

- AC1: Huỷ được ở Chờ xác nhận, Đã xác nhận, Đang đóng gói (T7, T9); bắt buộc nhập lý do.
- AC2: Đơn đã thanh toán online thì tạo yêu cầu Hoàn tiền ở trạng thái chờ xử lý.

### US-605 · Ghi nhận Hoàn tiền thủ công · P1

- AC1: Quản lý shop nhập mã giao dịch hoàn và ngày hoàn, yêu cầu chuyển sang Đã hoàn tiền (BR-REF-03); Người mua nhận email.
- AC2: Hoàn tiền đơn COD bằng chuyển khoản thì Quản lý shop nhập mã giao dịch và 4 số cuối tài khoản nhận; hệ thống không có ô nhập số tài khoản đầy đủ (BR-REF-04).

### US-606 · Ghi nhận Đổi trả · P1

- AC1: Chỉ tạo được cho đơn Đã giao trong vòng 7 ngày, tính đến lúc Quản lý shop ghi nhận; không ghi lùi ngày (BR-RET-01).
- AC2: Quản lý shop bắt buộc chọn Lý do Đổi trả: hàng lỗi, giao sai hoặc theo nhu cầu (BR-RET-10). Sửa được lý do đến khi xét Chấp nhận/Từ chối.
- AC3: Với lý do theo nhu cầu, dòng có Giá khuyến mãi giảm trên 50% không được chọn; với hàng lỗi hoặc giao sai thì chọn được (BR-RET-03).
- AC4: Phí ship gửi trả không vào số tiền Hoàn tiền; khi cửa hàng chịu phí, Quản lý shop hoàn riêng ngoài hệ thống và ghi chú vào yêu cầu (BR-RET-06).
- AC5: Quản lý shop xác nhận đã nhận hàng thì yêu cầu chuyển sang Đã nhận hàng; Tồn kho **chưa** được cộng lại.
- AC6: Quản lý shop Chấp nhận theo từng dòng: nhập số lượng được chấp nhận (từ 0 tới số lượng gửi trả) và chọn nhập lại Tồn kho hay không (hàng lỗi). Chỉ phần được chấp nhận và chọn nhập lại mới cộng lại Tồn kho (BR-INV-08, BR-RET-08).
- AC7: Số tiền Hoàn tiền đề xuất = phần Người mua đã thực trả cho số lượng được chấp nhận (BR-RET-07). Không dòng nào được chấp nhận thì yêu cầu bị Từ chối; hàng được gửi lại Người mua (BR-RET-09).

### US-607 · Xử lý đơn Hoàn hàng · P1

- AC1: Đơn Hoàn hàng hiện trong danh sách chờ Quản lý shop xác nhận nhận hàng về Kho; xác nhận xong thì cộng lại Tồn kho.
- AC2: Danh sách cũng gồm đơn huỷ T14 đã xác nhận hàng chưa rời Kho và còn cần nhập lại; không gồm hàng mất/hư, và không gồm đơn huỷ trước Bàn giao (Hàng chờ xuất của đơn đó đã trả về Tồn kho ngay khi huỷ, BR-INV-07). Hai thao tác xác nhận đồng thời hoặc gọi lại chỉ cộng tồn một lần.

### US-608 · Xử lý tiền về cho đơn không còn chờ thanh toán · P1

- AC1: Có danh sách các yêu cầu Hoàn tiền do hệ thống tự tạo (BR-PAY-05) để Quản lý shop xử lý, gồm cả đơn đã huỷ và đơn được trả tiền hai lần.

### US-609 · Xử lý Vận đơn gặp sự cố · P1

- AC1: Đơn Đang giao mà GHN báo mất hàng, hư hàng, sự cố, hoặc tự huỷ Vận đơn thì được gắn Cờ cần xử lý và hiện trong bộ lọc cờ (BR-SHP-08).
- AC2: Quản lý shop huỷ được đơn đó (T14), bắt buộc nhập lý do; đơn đã thanh toán online được tạo Hoàn tiền toàn bộ (BR-REF-05).
- AC3: Khi huỷ T14, Quản lý shop phải xác nhận hàng chưa rời Kho hay mất/hư. Chỉ hàng chưa rời Kho được đánh dấu chờ nhập lại; huỷ chưa tự tăng tồn. Quản lý shop xác nhận nhập lại theo US-607; hàng mất/hư không được nhập lại.
- AC4: Đơn Đang giao không có cờ này thì Quản lý shop không huỷ được.

### US-610 · Sửa thông tin giao hàng của đơn · P2

**Là** Quản lý shop, **tôi muốn** sửa thông tin liên hệ khi Người mua gọi báo nhập sai **để** không phải huỷ đơn và đặt lại.

- AC1: Đơn ở Chờ xác nhận, Đã xác nhận, hoặc Đang đóng gói khi chưa có Vận đơn đang tạo hay đã tạo thì Quản lý shop sửa được họ tên, số điện thoại, địa chỉ chi tiết (BR-ORD-10).
- AC2: Không sửa được tỉnh/thành, phường/xã, Dòng đơn hàng hay tiền; hệ thống hướng dẫn huỷ và đặt lại nếu cần đổi phường/xã.
- AC3: Bỏ ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)): không còn tra cứu đơn bằng Mã đơn + số điện thoại.
- AC4: Sửa số điện thoại không đổi lượt dùng Voucher đã tính theo số lúc đặt (BR-VCH-07).
- AC5: Mỗi lần sửa được ghi lịch sử giá trị cũ và mới.

---

## E7. Tồn kho (Quản lý shop)

### US-701 · Nhập kho và điều chỉnh · P1

- AC1: Nhập số lượng nhập kho cho từng Biến thể.
- AC2: Điều chỉnh tăng/giảm bắt buộc chọn lý do; mọi thay đổi được ghi lịch sử (BR-INV-09).
- AC3: Điều chỉnh giảm vượt quá Số lượng bán được thì báo lỗi kèm số tối đa giảm được (BR-INV-11).

### US-702 · Xem tồn kho · P1

- AC1: Xem theo Biến thể: Tồn kho, số đang Giữ hàng, Hàng chờ xuất, Số lượng bán được.
- AC2: Lọc các Biến thể có Số lượng bán được dưới một ngưỡng do Quản lý shop tự nhập khi lọc (mặc định 5). Ngưỡng này không phải cấu hình hệ thống.

### US-703 · Kiểm kê · P1

**Là** Quản lý shop, **tôi muốn** nhập số hàng đếm được trên kệ **để** Tồn kho khớp với thực tế mà không phải tự trừ hàng của các đơn chưa Bàn giao.

- AC1: Quản lý shop nhập số đếm thực tế của từng Biến thể; hệ thống hiện Tồn kho, Hàng chờ xuất và chênh lệch = số đếm − (Tồn kho + Hàng chờ xuất) (BR-INV-12).
- AC2: Cho trước Tồn kho 7 và 3 áo thuộc đơn COD chưa Bàn giao, khi Quản lý shop đếm được 10, thì chênh lệch bằng 0 và không có điều chỉnh nào.
- AC3: Xác nhận thì Tồn kho được điều chỉnh theo chênh lệch, tính tại lúc xác nhận, với lý do "kiểm kê" và được ghi lịch sử (BR-INV-09). Chênh lệch giảm vượt quá Số lượng bán được thì báo lỗi như US-701 AC3.

---

## E8. Quản lý Sản phẩm và Danh mục (Admin)

### US-801 · Quản lý Danh mục · P1

- AC1: Tạo Danh mục nhiều cấp, sắp xếp thứ tự hiển thị; chỉ đưa các nhóm cửa hàng thực sự bán vào bộ mặc định hiển thị. Cây do Admin quản lý, không hard-code theo Loại trang phục (BR-CAT-19, BR-CAT-30).
- AC2: Đổi tên hoặc cha không đổi slug; đổi cha không tạo vòng trong cây (BR-CAT-16).
- AC3: Ẩn Danh mục làm ẩn cả nhánh; đọc/lọc nhánh ẩn trả 404; lọc cha chỉ lấy nhánh con đang hiển thị. Việc này không đổi trạng thái Sản phẩm (BR-CAT-18).
- AC4: Tên tiếng Việt là nguồn dịch; thiếu bản dịch thì dùng tiếng Việt; giữ bản sửa tay và đánh dấu rà soát khi tên gốc đổi (BR-CAT-10.2–10.4).
- AC5: Thumbnail và banner đều tuỳ chọn, thay đổi độc lập; Category không có yêu cầu tối thiểu 3 ảnh của Sản phẩm (BR-CAT-17, BR-CAT-29).
- AC6: Chỉ gán Sản phẩm vào Danh mục lá; gán vào Danh mục cha bị từ chối, cả khi tạo hoặc cập nhật Sản phẩm. Admin được chọn lá đang ẩn, kể cả do tổ tiên bị ẩn; việc này không tự đổi trạng thái Sản phẩm hoặc ẩn Sản phẩm khỏi danh sách/tìm kiếm chung (BR-CAT-18, BR-CAT-32, BR-CAT-32.1).
- AC7: Thêm/chuyển con vào Danh mục có Sản phẩm gán trực tiếp bị từ chối, kể cả chỉ có Nháp hoặc Ngừng bán; Admin gán lại Sản phẩm vào các lá đích trước, hệ thống không tự chuyển. Thao tác đồng thời không để lại Sản phẩm gán trực tiếp vào cha (BR-CAT-32).
- AC8: Luxury/Hàng mới là Nhóm giới thiệu riêng, không bắt Sản phẩm chọn chúng thay Category chính. Chức năng quản lý nhóm thuộc giai đoạn sau; giai đoạn hiện tại ưu tiên Auth, Category và tạo Sản phẩm (BR-CAT-31).
- AC9: Trước khi bật ràng buộc lá, rà soát dữ liệu cũ và gán lại thủ công mọi Sản phẩm đang gán vào cha nếu có; chỉ bật sau khi xác nhận không còn vi phạm, không tự phân loại hoặc tự chuyển (BR-CAT-32.2).

### US-802 · Tạo Sản phẩm và Biến thể · P1

- AC1: Nhập tên, mô tả (tiếng Việt), danh mục, Giới tính. Cân nặng cần cho Hàng có sẵn hợp lệ, trừ Bộ vest; bản Nháp được bổ sung sau (BR-CAT-06, BR-CAT-14, BR-CAT-28).
- AC2: Chọn size và màu từ danh sách size và bảng màu dùng chung (BR-CAT-11) thì hệ thống sinh ma trận Biến thể; Admin nhập SKU và giá cho từng Biến thể. Chỉ áp dụng với Hàng có sẵn, trừ Bộ vest liên kết các món (BR-CAT-26). Sản phẩm không có size dùng size `FREESIZE` (BR-CAT-02).
- AC3: SKU trùng thì báo lỗi (BR-CAT-03).
- AC4: Upload ảnh theo màu hoặc ảnh chung không gắn màu (BR-CAT-05).
- AC5: Chọn Loại trang phục; Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) cần Phom để hợp lệ; bản Nháp được bổ sung sau (BR-CAT-14, BR-CAT-22, BR-CAT-28).
- AC6: Bật hoặc tắt Hàng có sẵn và May đo; hoàn thiện Giá từ và danh sách Vải để May đo hợp lệ. Bản Nháp được bổ sung sau (BR-CAT-20, BR-CAT-21, BR-CAT-25, BR-CAT-28).
- AC7: Cho trước tên, Danh mục, Giới tính, Loại trang phục nếu có và ít nhất một Phương thức bán được chọn, khi Admin lưu Nháp dù chưa có cân nặng, Phom, Giá từ, Vải, Biến thể, ảnh hoặc đủ liên kết Bộ vest, thì lưu thành công ở `draft` và không hiện trên storefront (BR-CAT-28).
- AC8: Giá trị đã nhập vẫn phải hợp lệ: cân nặng âm, Phom ngoài danh sách, Giá từ không dương hoặc liên kết không đúng loại/Giới tính đều bị từ chối, dù đang lưu Nháp (BR-CAT-28.3).

### US-803 · Đăng bán và ngừng bán · P1

- AC1: Chuyển Sản phẩm `draft` → `active` → `archived`. Sản phẩm đã có đơn không xoá được (BR-CAT-09).
- AC2: Đăng hoặc giữ `active` khi không còn Phương thức bán nào bật và hợp lệ thì báo lỗi, kể cả khi gọi API trực tiếp (BR-CAT-20).
- AC3: Chuyển `draft` hoặc `archived` sang `active` khi có dưới 3 ảnh Sản phẩm khác nhau thì bị từ chối, dù đã có Phương thức bán hợp lệ; có ít nhất 3 ảnh chung hoặc theo màu thì đạt điều kiện ảnh. Áp dụng cho Sản phẩm mới và cũ; không bắt riêng 3 ảnh cho mỗi màu, ảnh Vải hoặc món thành phần không thay thế ảnh Sản phẩm (BR-CAT-29.1, BR-CAT-29.2).
- AC4: Ngừng bán rồi mở bán lại giữ ảnh cũ gắn với mẫu, không gỡ/xoá hay yêu cầu tải lại; các ảnh này được dùng lại và tính vào mức tối thiểu (BR-CAT-29.3).
- AC5: Trước khi áp dụng quy tắc mới, rà soát và bổ sung ảnh cho Sản phẩm cũ chưa đủ 3 ảnh; giữ trạng thái trong lúc rà soát, không tự ngừng bán hàng loạt trong migration (BR-CAT-29.4).

### US-804 · Đặt Giá khuyến mãi · P1

- AC1: Chọn Biến thể (hoặc toàn bộ Biến thể của một Sản phẩm), nhập giá khuyến mãi và thời gian.
- AC2: Giá khuyến mãi ≥ giá bán thì báo lỗi; trùng thời gian với Giá khuyến mãi khác thì báo lỗi (BR-PRC-01, BR-PRC-02).
- AC3: Hạ Giá bán của Biến thể xuống bằng hoặc thấp hơn một Giá khuyến mãi đang hoặc sắp hiệu lực thì báo lỗi (BR-PRC-05).
- AC4: Đặt cho toàn bộ Biến thể nhận một số tiền chung hoặc % giảm; % tính riêng từng Biến thể, làm tròn xuống đến đồng; cả lô thành công hoặc thất bại cùng nhau.
- AC5: Sửa, xoá, kết thúc sớm theo BR-PRC-06.

### US-805 · Quản lý danh sách size và bảng màu · P1

- AC1: Thêm size (tên, thứ tự hiển thị) và màu (mã, tên tiếng Việt, mã hex) (BR-CAT-11).
- AC2: Size hoặc màu đã có Biến thể dùng thì chỉ ẩn được, không xoá được; size hoặc màu đã ẩn không chọn được cho Biến thể mới.

### US-806 · Quản lý Bảng số đo · P2

- AC1: Với mỗi cặp Loại trang phục × Giới tính, nhập số đo cơ thể cho từng size theo các cột cố định của Loại trang phục; số đo tính bằng cm, làm tròn 0,5 cm (BR-CAT-23).
- AC2: Storefront đọc được Bảng số đo của một Sản phẩm theo Loại trang phục và Giới tính của nó.

### US-807 · Quản lý Vải, Kiểu ve, Kiểu cổ · P2

- AC1: Thêm và sửa Vải với đủ thông tin, màu trong bảng màu và ảnh (BR-CAT-24).
- AC2: Thêm Kiểu ve và Kiểu cổ với tên và ảnh người mẫu mặc kiểu đó (BR-CAT-25).
- AC3: Vải, Kiểu ve, Kiểu cổ chỉ ẩn được; mục đã ẩn không hiện trên web và không chọn được mới, nơi đã dùng giữ nguyên (BR-CAT-24).

### US-808 · Tạo Bộ vest · P2

- AC1: Tạo Sản phẩm Loại trang phục Bộ vest, liên kết đúng một Áo vest, một Quần âu và tối đa một Gile cùng Giới tính; sai loại hoặc khác Giới tính thì báo lỗi (BR-CAT-26).
- AC2: Hàng có sẵn của Bộ vest chỉ hợp lệ khi Áo vest và Quần âu đều `active` với Hàng có sẵn hợp lệ (BR-CAT-20, BR-CAT-26).

---

## E9. Khuyến mãi (Admin)

### US-901 · Tạo Voucher · P1

- AC1: Nhập mã, kiểu giảm (% kèm mức tối đa, hoặc số tiền cố định), giá trị đơn tối thiểu, tổng lượt, lượt mỗi Người mua, thời gian hiệu lực (BR-VCH-03, BR-VCH-04).
- AC2: Xem được số lượt đã dùng; vô hiệu hoá Voucher bất kỳ lúc nào.
- AC3: Sửa và xoá theo BR-VCH-11.

---

## E10. Quản trị hệ thống (Admin)

### US-1001 · Quản lý Tài khoản Quản lý shop · P1

**Là** Admin, **tôi muốn** mời và quản lý Tài khoản Quản lý shop **để** người vận hành shop có Tài khoản mà tôi không phải biết mật khẩu của họ.

- AC1: Admin mời bằng cách nhập **email**, không nhập gì khác. Email đã thuộc một Tài khoản (kể cả Tài khoản Khách hàng) thì báo "Email đã được sử dụng" và không mời được.
- AC2: Mời thành công thì hệ thống tạo Tài khoản Quản lý shop ở trạng thái Chờ kích hoạt và gửi Lời mời (BR-AUTH-02). Người được mời kích hoạt theo US-1201.
- AC3: Danh sách Tài khoản nội bộ hiện trạng thái Tài khoản và trạng thái Lời mời (Đang chờ, Đã chấp nhận, Hết hạn). Tài khoản chưa có họ tên thì hiện email.
- AC4: Admin gửi lại Lời mời cho Tài khoản Chờ kích hoạt; Lời mời cũ hết hiệu lực ngay.
- AC5: Admin sửa được họ tên và email. Đổi email thì email mới phải chưa thuộc Tài khoản nào; mọi Phiên đăng nhập của Tài khoản mất hiệu lực ngay, Tài khoản về Chờ kích hoạt, mật khẩu cũ bị xoá và Lời mời mới gửi tới email mới. Tài khoản đang Vô hiệu hoá thì giữ Vô hiệu hoá, không gửi Lời mời; Admin bật lại rồi gửi lại Lời mời ([07 §2.2](./07-identity-access.md#22-tài-khoản-quản-lý-shop)).
- AC6: Admin vô hiệu hoá và bật lại được Tài khoản Quản lý shop. Vô hiệu hoá thì mọi Phiên đăng nhập mất hiệu lực ngay (BR-AUTH-06) và Lời mời đang chờ hết hiệu lực. Bật lại Tài khoản đã có mật khẩu thì về Hoạt động; chưa có mật khẩu thì về Chờ kích hoạt và Admin gửi lại Lời mời.
- AC7: Không có thao tác nào trên Tài khoản Admin. Không tạo được Admin trên back-office (xem [02-actors-permissions.md](./02-actors-permissions.md) mục 1).

### US-1002 · Cấu hình vận hành · P1

- AC1: Sửa được Phí ship dự phòng, ngưỡng miễn phí ship, hạn mức COD; mọi lần sửa được ghi lịch sử.
- AC2: Thời gian Giữ hàng và hạn link thanh toán là cố định, không sửa được (BR-INV-05). Thông tin doanh nghiệp và các chính sách là nội dung tĩnh của Frontend ở MVP (xem [06-compliance.md](./06-compliance.md) mục 4).
- AC3: Chỉ Admin xem và sửa được ba giá trị cấu hình cùng lịch sử thay đổi, qua Quyền `ADMINISTRATION_SETTINGS_VIEW` và `ADMINISTRATION_SETTINGS_MANAGE`; Quản lý shop không có hai Quyền này (business/02 §3.2).

### US-1003 · Báo cáo doanh thu cơ bản · P2

- AC1: Doanh thu theo ngày/tháng chỉ tính đơn **Hoàn tất**, ghi vào ngày Hoàn tất; Doanh thu của đơn = Tổng tiền đơn − Hoàn tiền của Đổi trả (BR-REV-01). Báo cáo tách tiền hàng và Phí ship (BR-REV-02).
- AC2: Cho trước Người mua trả tiền hai lần cho một đơn và lần thứ hai được hoàn (BR-PAY-05), khi đơn Hoàn tất, thì Doanh thu của đơn vẫn bằng Tổng tiền đơn.
- AC3: Có thêm số liệu tạm cho đơn Đã giao chưa Hoàn tất, hiển thị tách khỏi Doanh thu.
- AC4: Admin xuất danh sách đơn đã thu tiền theo ngày ra file rồi gửi cho kế toán xuất hoá đơn (xem [06-compliance.md](./06-compliance.md)).

### US-1004 · Ánh xạ phường/xã sang GHN · P1

- AC1: Admin xem danh sách phường/xã chưa có ánh xạ sang GHN, kèm số đơn đang có Cờ cần xử lý `shipment_creation_failed` do phường chưa ánh xạ (`details.reason = ghn_ward_unmapped`).
- AC2: Admin chọn ID tỉnh và phường của GHN (địa chỉ 2 cấp, không có quận) cho một phường/xã; lưu xong thì Quản lý shop bàn giao các đơn đó như bình thường rồi gỡ cờ.
- AC3: Story này có thể bỏ nếu kiểm tra cho thấy API GHN đã dùng địa chỉ 2 cấp (xem [fulfillment.md](../architecture/modules/fulfillment.md#102-địa-chỉ-2-cấp-và-ánh-xạ-sang-ghn) mục 10.2).

---

## E11. Dữ liệu cá nhân

### US-1101 · Yêu cầu xoá dữ liệu · P1

- AC1: Khách hàng gửi yêu cầu xoá trong tài khoản; Khách hàng Chờ kích hoạt hoặc bị Vô hiệu hoá (không đăng nhập được) gửi qua kênh hỗ trợ, Quản lý shop xác minh người yêu cầu.
- AC2: Quản lý shop xử lý yêu cầu thì thông tin cá nhân được ẩn danh, dữ liệu đơn vẫn giữ cho kế toán (CMP-05).
- AC3: Tài khoản đã ẩn danh không đăng nhập được nữa, và email của nó không đăng ký lại được (BR-AUTH-09).
- AC4: Yêu cầu chỉ được hoàn thành khi mọi Đơn hàng của người đó đã ở trạng thái cuối (Hoàn tất, Đã huỷ, Hoàn hàng) và không còn Hoàn tiền nào chờ xử lý; trước đó yêu cầu ở trạng thái chờ.
- AC5: Yêu cầu của Khách hàng áp cho mọi Đơn hàng của Tài khoản đó (CMP-05.7).
- AC6: Quản lý shop không xác minh được người yêu cầu qua kênh hỗ trợ thì chuyển yêu cầu sang Từ chối, bắt buộc nhập lý do; thao tác được ghi lịch sử. Người yêu cầu được gửi yêu cầu mới (CMP-05.8).
- AC7: Với Đơn hàng lịch sử chưa gắn Tài khoản, Quản lý shop tiếp nhận yêu cầu qua hỗ trợ và xác minh từng đơn theo CMP-05.9; hồ sơ không đạt bị loại riêng, hồ sơ đạt vẫn được xử lý. Nếu không có hồ sơ nào đạt thì từ chối yêu cầu, bắt buộc nhập lý do. Không gom đơn chỉ dựa trên số điện thoại và không gán đơn vào Tài khoản. Nếu người yêu cầu cũng có đơn đã gắn Tài khoản, gửi yêu cầu riêng trong Tài khoản (CMP-05.7, CMP-05.9).

### US-1102 · Lịch sử truy cập dữ liệu Người mua · P2

- AC1: Mỗi lần Quản lý shop mở chi tiết Khách hàng, mở chi tiết Đơn hàng, hoặc tìm đơn theo số điện thoại đều được ghi lại: ai, lúc nào, xem dữ liệu của ai (CMP-07).
- AC2: Mở danh sách đơn không được ghi.

---

## E12. Đăng nhập back-office (Quản lý shop, Admin)

Epic này là phía back-office của E5: cùng quy tắc `BR-AUTH-*`, nhưng Tài khoản đến từ Lời mời thay vì tự đăng ký, và không có đăng nhập Google. Luồng và sơ đồ: [07-identity-access.md](./07-identity-access.md).

### US-1201 · Nhận Lời mời và kích hoạt · P1

**Là** Quản lý shop được mời, **tôi muốn** tự đặt mật khẩu từ Lời mời **để** không ai khác biết mật khẩu của tôi.

- AC1: Mở Lời mời còn hiệu lực thì vào trang đặt mật khẩu của back-office: nhập mật khẩu và nhập lại (BR-AUTH-03). Đặt xong thì Tài khoản chuyển sang Hoạt động, Lời mời chuyển sang Đã chấp nhận, và người dùng được đăng nhập back-office luôn.
- AC2: Lời mời đã dùng, đã bị thay hoặc quá hạn thì báo "Lời mời không còn hiệu lực, liên hệ Admin để được gửi lại". Người được mời không tự gửi lại được.
- AC3: Tài khoản chưa có họ tên thì back-office hiện email; người dùng tự cập nhật họ tên sau (US-1204).

### US-1202 · Đăng nhập back-office · P1

- AC1: Tài khoản nội bộ Hoạt động đăng nhập bằng email và mật khẩu đúng thì vào được back-office; menu và thao tác theo Vai trò ([02-actors-permissions.md](./02-actors-permissions.md) mục 3.2).
- AC2: Sai email, sai mật khẩu, Tài khoản Chờ kích hoạt, Tài khoản Vô hiệu hoá, hoặc Tài khoản Khách hàng đều nhận cùng một lỗi "Email hoặc mật khẩu không đúng".
- AC3: Back-office không có đăng nhập Google.
- AC4: Không khoá Tài khoản sau nhiều lần đăng nhập sai; hệ thống chỉ giới hạn số lần thử theo mạng (BR-AUTH-07).

### US-1203 · Quên mật khẩu back-office · P1

- AC1: Giống US-503 AC1 và AC3: luôn hiện cùng một thông báo; đặt lại thành công thì mọi Phiên đăng nhập cũ mất hiệu lực. Link đặt lại mở trang của back-office.
- AC2: Tài khoản Chờ kích hoạt hoặc Vô hiệu hoá không nhận email nào; người dùng vẫn thấy thông báo chung. Tài khoản Chờ kích hoạt cần Admin gửi lại Lời mời.
- AC3: Admin quên mật khẩu cũng dùng luồng này; không cần dev can thiệp.

### US-1204 · Hồ sơ và đổi mật khẩu của chính mình · P1

- AC1: Quản lý shop và Admin tự sửa được họ tên của mình. Không tự sửa được email và Vai trò.
- AC2: Đổi mật khẩu theo đúng quy tắc của US-507 (cùng một chức năng cho mọi loại Tài khoản).
- AC3: Đổi người phụ trách Admin thì người mới đăng nhập bằng thông tin được bàn giao và đổi mật khẩu ngay theo AC2.

### US-1205 · Đăng xuất back-office · P2

- AC1: Giống US-508: đăng xuất thiết bị đang dùng, hoặc đăng xuất khỏi mọi thiết bị.

---

## E13. Quản lý Khách hàng (back-office)

Quản lý shop và Admin xem và khoá Tài khoản Khách hàng. Luồng và sơ đồ: [08-customer-account.md](./08-customer-account.md).

### US-1301 · Xem Khách hàng · P2

**Là** Quản lý shop, **tôi muốn** tìm và xem một Khách hàng **để** xử lý đơn, Yêu cầu xoá dữ liệu và quyết định có khoá Tài khoản hay không.

- AC1: Danh sách Khách hàng có phân trang, tìm theo email hoặc số điện thoại, lọc theo Trạng thái Tài khoản. Tài khoản Đã ẩn danh hiện như mọi Tài khoản khác nhưng không còn thông tin cá nhân.
- AC2: Chi tiết Khách hàng hiện họ tên, email, số điện thoại, Trạng thái Tài khoản, ngày tạo, cách đăng nhập (mật khẩu, Google hay cả hai), danh sách đơn đã gắn (Mã đơn, ngày đặt, trạng thái, Tổng tiền đơn) và lý do của lần khoá gần nhất nếu có.
- AC3: Chi tiết không hiện sổ địa chỉ và không cho sửa thông tin Khách hàng.
- AC4: Mỗi lần mở chi tiết Khách hàng được ghi lịch sử truy cập (CMP-07, US-1102). Mở danh sách thì không ghi.

### US-1302 · Khoá và mở khoá Tài khoản Khách hàng · P2

**Là** Quản lý shop, **tôi muốn** khoá Tài khoản của một Khách hàng gây hại, ví dụ bom hàng, **để** họ không dùng Tài khoản đó được nữa.

- AC1: Khoá được Tài khoản Khách hàng đang Chờ kích hoạt hoặc Hoạt động. Khoá bắt buộc nhập lý do; thao tác được ghi lịch sử (ai, lúc nào, lý do).
- AC2: Khoá xong thì Tài khoản ở trạng thái Vô hiệu hoá, mọi Phiên đăng nhập mất hiệu lực ngay (BR-AUTH-06), và Link kích hoạt hoặc link đặt lại đang còn hạn hết hiệu lực. Hệ thống không gửi thư báo cho Khách hàng.
- AC3: Tài khoản Vô hiệu hoá đăng nhập bằng mật khẩu hay Google đều nhận lỗi chung (BR-AUTH-01); quên mật khẩu không gửi thư nào.
- AC4: Khoá chặn đăng nhập, nên người đó không thêm vào giỏ hay đặt đơn được bằng Tài khoản này (BR-ORD-12). Đơn đã đặt trước khi khoá vẫn được xử lý bình thường.
- AC5: Mở khoá Tài khoản đã có mật khẩu hoặc đã liên kết Google thì về Hoạt động; chưa có cả hai thì về Chờ kích hoạt. Mở khoá được ghi lịch sử, không cần lý do.
- AC6: Tài khoản Đã ẩn danh không khoá và không mở khoá được. Tài khoản Chờ kích hoạt hoặc Vô hiệu hoá vẫn được ẩn danh khi Yêu cầu xoá dữ liệu hoàn thành (US-1101).
- AC7: Chỉ khoá được Tài khoản Khách hàng ở chức năng này; Tài khoản Quản lý shop do Admin quản lý theo US-1001.
