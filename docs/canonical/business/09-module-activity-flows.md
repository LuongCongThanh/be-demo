# 09. Sơ đồ hoạt động Auth, Category và Product

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)).
> Đây là luồng nghiệp vụ mục tiêu, không phải xác nhận toàn bộ API đã triển khai. Quy tắc gốc ở [03-user-stories.md](./03-user-stories.md), [04-business-rules.md](./04-business-rules.md) và [07-identity-access.md](./07-identity-access.md).

Phạm vi sơ đồ là ba module đang được làm rõ: Auth, Category và Product. Đổi trả được bàn riêng. Yêu cầu xoá/ẩn danh dữ liệu vẫn thuộc MVP theo US-1101 và CMP-05, nhưng không nằm trong các sơ đồ ở tài liệu này; luồng nằm tại [08-customer-account.md](./08-customer-account.md).

Các tên trường trong phần Product mô tả dữ liệu nghiệp vụ; không phải hợp đồng request mới. Các phần Loại trang phục, Phương thức bán, Vải, Bộ vest và điều kiện đăng bán mới còn chờ Ticket 79–83.

## 1. Auth

### 1.1. Khách hàng đăng ký bằng email và kích hoạt

Nguồn: US-501, BR-AUTH-01/02/03/11, CMP-01/02/03, [07 §3.1](./07-identity-access.md#31-đăng-ký-và-kích-hoạt-tài-khoản-khách-hàng-us-501). Mermaid bên dưới là sơ đồ hiện hành.

```mermaid
flowchart TD
    A([Bắt đầu trên storefront]) --> B["Nhập email, họ tên, đồng ý xử lý dữ liệu và chọn riêng email marketing nếu muốn"]
    B --> C{"Định dạng hợp lệ và đã đồng ý?"}
    C -- "Chưa" --> B
    C -- "Có" --> D{"Email thuộc tài khoản nào?"}
    D -- "Chưa có" --> E["Tạo Khách hàng Chờ kích hoạt<br/>Lưu riêng hai lựa chọn và gửi link 24 giờ"]
    D -- "Khách hàng Chờ kích hoạt" --> F["Gửi link mới, thay link cũ<br/>Không ghi đè hồ sơ hay bằng chứng đồng ý"]
    D -- "Hoạt động, Vô hiệu hoá hoặc nội bộ" --> G["Gửi thư cảnh báo cho chủ email<br/>Không tạo hoặc sửa tài khoản"]
    E --> H["Cùng phản hồi: Kiểm tra email<br/>để kích hoạt tài khoản"]
    F --> H
    G --> H
    H --> I{"Người nhận có link để mở?"}
    I -- "Không" --> Z([Kết thúc yêu cầu đăng ký])
    I -- "Có" --> J{"Link còn hiệu lực và chưa dùng?"}
    J -- "Không" --> K["Báo link không còn hiệu lực<br/>Cho gửi lại với phản hồi chung"]
    K --> K2{"Tài khoản vẫn là Khách hàng Chờ kích hoạt?"}
    K2 -- "Có" --> F
    K2 -- "Không" --> H
    J -- "Có" --> L{"Đã có bằng chứng đồng ý?"}
    L -- "Thiếu" --> M["Hiện chính sách và checkbox không tick sẵn"]
    M --> N{"Đã đồng ý?"}
    N -- "Chưa" --> M
    N -- "Có" --> O["Nhập và xác nhận mật khẩu hợp lệ"]
    L -- "Có" --> O
    O --> P["Dùng link một lần, bổ sung đồng ý nếu thiếu<br/>Chuyển Hoạt động và xác thực email"]
    P --> Q([Đăng nhập storefront luôn])
```

Không nhập mật khẩu ở form đăng ký. Chưa bổ sung đồng ý thì không dùng link, không kích hoạt và không cấp Phiên. Các nhánh email đã có không trả lỗi công khai tiết lộ tài khoản.

### 1.2. Khách hàng đăng nhập Google

Nguồn: US-502, BR-AUTH-08/11, CMP-01/02/03, [07 §3.2](./07-identity-access.md#32-đăng-nhập-google-trên-storefront-us-502). Mermaid bên dưới là sơ đồ hiện hành.

```mermaid
flowchart TD
    A([Chọn Google trên storefront]) --> B{"Google xác minh danh tính thành công?"}
    B -- "Không" --> X([Không tạo tài khoản hoặc cấp Phiên])
    B -- "Có" --> C{"Email thuộc tài khoản nào?"}
    C -- "Nội bộ hoặc Khách hàng Vô hiệu hoá" --> Y([Lỗi đăng nhập chung])
    C -- "Chưa có" --> D["Xin đồng ý xử lý dữ liệu<br/>Email marketing là câu hỏi riêng, không bắt buộc"]
    C -- "Khách hàng Chờ kích hoạt" --> E{"Có bằng chứng đồng ý?"}
    E -- "Thiếu" --> D
    E -- "Có" --> F["Liên kết Google, chuyển Hoạt động<br/>Xác thực email và vô hiệu link kích hoạt cũ"]
    D --> G{"Đã đồng ý?"}
    G -- "Chưa" --> X
    G -- "Có" --> H["Ghi riêng các lựa chọn đã chọn<br/>Tạo Khách hàng mới hoặc kích hoạt tài khoản đang chờ"]
    H --> F
    C -- "Khách hàng Hoạt động" --> I["Liên kết Google vào tài khoản đã có"]
    F --> K{"Đã có lựa chọn email marketing?"}
    I --> K
    K -- "Chưa" --> L["Hỏi riêng, không bắt buộc; lưu câu trả lời"]
    K -- "Rồi" --> J([Cấp Phiên và vào storefront])
    L --> J
```

Google không dùng cho back-office. Thiếu đồng ý xử lý dữ liệu thì không liên kết, kích hoạt hoặc cấp Phiên. Khách hàng Hoạt động không bị buộc đồng ý xử lý dữ liệu lại hàng loạt; nếu lần liên kết Google đầu tiên chưa có lựa chọn marketing thì hỏi riêng.

### 1.3. Tài khoản nội bộ và đăng nhập bằng mật khẩu

[Mở ảnh SVG](./assets/module-activity/auth-internal-login.svg). Nguồn: US-1001, US-1201/1202, BR-AUTH-08, [07 §3.3–3.4](./07-identity-access.md#33-mời-và-kích-hoạt-quản-lý-shop-us-1001-us-1201).

```mermaid
flowchart TD
    A([Cần tài khoản nội bộ]) --> B{"Admin hay Quản lý shop?"}
    B -- "Admin duy nhất" --> C["Dev tạo bằng seed khi triển khai"]
    B -- "Quản lý shop" --> D["Admin nhập email để mời"]
    D --> E{"Email chưa thuộc tài khoản nào?"}
    E -- "Không" --> F([Báo email đã được sử dụng])
    E -- "Có" --> G["Tạo tài khoản Chờ kích hoạt<br/>Gửi Lời mời một lần, hạn 24 giờ"]
    G --> H["Người được mời mở link"]
    H --> I{"Lời mời còn hiệu lực?"}
    I -- "Không" --> J([Liên hệ Admin để gửi lại])
    I -- "Có" --> K["Tự đặt và xác nhận mật khẩu<br/>Chuyển Hoạt động, chấp nhận Lời mời"]
    K --> L([Đăng nhập back-office luôn])
    C --> M["Nhập email và mật khẩu trên back-office"]
    N([Tài khoản đã có]) --> O["Chọn storefront hoặc back-office<br/>Nhập email và mật khẩu"]
    M --> P{"Hoạt động, mật khẩu đúng<br/>và đúng loại tài khoản cho bề mặt?"}
    O --> P
    P -- "Không" --> Q([Email hoặc mật khẩu không đúng])
    P -- "Có" --> R["Cấp Phiên đăng nhập"]
    R --> S{"Bề mặt sử dụng?"}
    S -- "Storefront" --> T([Khách hàng vào storefront])
    S -- "Back-office" --> U([Vào back-office theo quyền của Vai trò])
```

Admin tạo Category/Product; Quản lý shop không có quyền ghi hai nhóm này. Bật lại tài khoản Quản lý shop chưa có mật khẩu không tự gửi thư: Admin gửi lại Lời mời bằng thao tác riêng (US-1001 AC6).

### 1.4. Quên mật khẩu

[Mở ảnh SVG](./assets/module-activity/auth-password-reset.svg). Nguồn: US-503/1203, BR-AUTH-04/06, [07 §3.5](./07-identity-access.md#35-quên-mật-khẩu-us-503-us-1203).

```mermaid
flowchart TD
    A([Gửi email quên mật khẩu]) --> B["Luôn trả thông báo chung<br/>Nếu email tồn tại, chúng tôi đã gửi hướng dẫn"]
    A --> C{"Tài khoản nào?"}
    C -- "Hoạt động, đúng bề mặt" --> D["Gửi link đặt lại một lần, hạn 1 giờ"]
    C -- "Khách hàng Chờ kích hoạt trên storefront" --> E([Gửi Link kích hoạt mới])
    C -- "Không tồn tại, Vô hiệu hoá, sai bề mặt<br/>hoặc nội bộ Chờ kích hoạt" --> F([Không gửi thư])
    D --> G["Người nhận mở link và nhập mật khẩu mới"]
    G --> H{"Link và mật khẩu hợp lệ?"}
    H -- "Không" --> I([Từ chối, không đổi mật khẩu])
    H -- "Có" --> J["Dùng link một lần, lưu mật khẩu mới<br/>Thu hồi mọi Phiên đăng nhập cũ"]
    J --> K([Đặt lại mật khẩu hoàn tất])
```

Khách hàng chỉ đăng nhập Google cũng dùng luồng này để đặt mật khẩu lần đầu. Đổi mật khẩu khi đang đăng nhập và đăng xuất theo [07 §3.6](./07-identity-access.md#36-đổi-mật-khẩu-và-đăng-xuất-us-507-us-508-us-1204-us-1205): đổi mật khẩu giữ Phiên hiện tại, thu hồi các Phiên khác; đăng xuất mọi thiết bị thu hồi tất cả.

## 2. Category: tạo Danh mục

[Mở ảnh SVG](./assets/module-activity/category-create.svg). Nguồn: US-801, BR-CAT-10/16/17/18/19/30/32 và [Category content](../architecture/modules/catalog.md#10-bản-dịch-và-ảnh-danh-mục-đã-triển-khai).

```mermaid
flowchart TD
    A([Mở chức năng tạo Danh mục]) --> B{"Đã đăng nhập và là Admin?"}
    B -- "Không" --> X([Từ chối thao tác])
    B -- "Có" --> C["Nhập tên Việt, chọn cha hoặc để gốc<br/>Chọn thứ tự và cờ hiển thị"]
    C --> D{"Tên hợp lệ, cha tồn tại nếu chọn<br/>và cha không có Sản phẩm gán trực tiếp?"}
    D -- "Không" --> E["Báo lỗi, cho sửa dữ liệu"]
    E --> C
    D -- "Có" --> F["Sinh slug từ tên Việt"]
    F --> G{"Slug chưa được dùng?"}
    G -- "Không" --> E
    G -- "Có" --> H["Lưu Danh mục và trả kết quả ngay"]
    H --> I{"Admin muốn thêm ảnh?"}
    I -- "Không" --> J([Tạo Danh mục hoàn tất])
    I -- "Có" --> K["Tải và gắn thumbnail hoặc banner<br/>Hai ảnh độc lập, đều tuỳ chọn"]
    K --> L{"Ảnh hợp lệ?"}
    L -- "Có" --> J
    L -- "Không" --> M["Báo lỗi ảnh<br/>Danh mục đã lưu vẫn còn"]
    M --> I
    H -. "Không chặn kết quả lưu" .-> N["Dịch nền sang các ngôn ngữ đang bật"]
    N --> O{"Đã có bản dịch?"}
    O -- "Có" --> P["Hiển thị bản dịch theo ngôn ngữ"]
    O -- "Chưa hoặc dịch lỗi" --> Q["Dùng tên Việt<br/>Admin có thể sửa hoặc thử dịch lại"]
```

- Thứ tự mặc định là 0, cờ hiển thị mặc định bật. Không phải đợi ảnh hoặc bản dịch để lưu Danh mục.
- Slug cố định sau khi tạo; đổi tên hoặc đổi cha không đổi slug. Trùng slug lúc tạo bị từ chối.
- Cha bị ẩn làm cả nhánh không hiện; điều đó không tự ngừng bán Sản phẩm thuộc nhánh. Danh mục không mang Giới tính; Giới tính là thuộc tính của Sản phẩm.
- Quy tắc đích đã chốt: chỉ gán Sản phẩm vào Danh mục lá. Không thêm/chuyển con vào Danh mục đang có Sản phẩm gán trực tiếp ở bất kỳ trạng thái; Admin phải gán lại trước (BR-CAT-32). Code hiện tại chưa áp dụng hai ràng buộc này.
- Admin được chọn Danh mục lá đang ẩn, kể cả do tổ tiên bị ẩn (BR-CAT-32.1); điều này không tự ẩn Sản phẩm đang bán khỏi danh sách/tìm kiếm chung. Trước khi bật ràng buộc lá, rà soát và gán lại thủ công Sản phẩm cũ đang thuộc cha nếu có (BR-CAT-32.2).
- Cây nhóm hàng theo BR-CAT-30 chưa được seed; chức năng Nhóm giới thiệu theo BR-CAT-31 thuộc giai đoạn sau.

## 3. Product

### 3.1. Tạo Nháp và bổ sung dữ liệu

[Mở ảnh SVG](./assets/module-activity/product-create.svg). Nguồn: US-802/808, BR-CAT-02/05/06/14/20/21/22/25/26/28/32.

```mermaid
flowchart TD
    A([Mở chức năng tạo Sản phẩm]) --> B{"Đã đăng nhập và là Admin?"}
    B -- "Không" --> X([Từ chối thao tác])
    B -- "Có" --> C["Nhập tên, Danh mục, Giới tính<br/>Loại trang phục nếu có"]
    C --> D["Chọn Hàng có sẵn, May đo hoặc cả hai"]
    D --> E{"Dữ liệu đã nhập hợp lệ<br/>và Danh mục là lá tồn tại?"}
    E -- "Không" --> F["Báo lỗi và cho sửa"]
    F --> C
    E -- "Có" --> G["Lưu Nháp, sinh slug<br/>Chưa hiện trên storefront"]
    G --> H{"Có bật Hàng có sẵn?"}
    H -- "Không" --> M{"Có bật May đo?"}
    H -- "Có" --> I{"Loại trang phục là Bộ vest?"}
    I -- "Không" --> J["Bổ sung cân nặng<br/>Phom nếu Loại trang phục yêu cầu"]
    J --> K["Chọn size và màu<br/>Tạo Biến thể với SKU và Giá bán"]
    K --> M
    I -- "Có" --> L["Liên kết một Áo vest và một Quần âu<br/>Gile tuỳ chọn, các món cùng Giới tính"]
    L --> M
    M -- "Có" --> N["Bổ sung Giá từ và danh sách Vải<br/>Tuỳ chọn May đo theo Loại trang phục"]
    M -- "Không" --> O["Thêm ảnh chung hoặc ảnh theo màu<br/>Giữ ảnh cũ của mẫu"]
    N --> O
    O --> P{"Admin muốn đăng bán ngay?"}
    P -- "Chưa" --> Q([Giữ Nháp, bổ sung tiếp sau])
    P -- "Có" --> R([Sang luồng kiểm tra đăng bán])
```

Nháp được thiếu dữ liệu riêng ở các bước bổ sung; nếu Admin chưa nhập thì vẫn lưu và quay lại sau. Giá trị đã nhập vẫn phải đúng. Nhánh Hàng có sẵn và May đo đều được đi qua khi bật cả hai.

| Nhóm dữ liệu                                                      | Nhập ở đâu                                                        |
| ----------------------------------------------------------------- | ----------------------------------------------------------------- |
| Tên, mô tả, Danh mục, Giới tính, Loại trang phục, Phương thức bán | Sản phẩm                                                          |
| Phom cố định của Hàng có sẵn, cân nặng                            | Sản phẩm từng món; Bộ vest không có hai trường này riêng          |
| Size, màu, SKU, Giá bán                                           | Biến thể của từng món; Bộ vest không có Biến thể riêng            |
| Giá từ, danh sách Vải                                             | May đo của Sản phẩm; Bộ vest May đo có Giá từ cho cả bộ           |
| Áo vest, Quần âu, Gile tuỳ chọn                                   | Liên kết các Sản phẩm thành Bộ vest Hàng có sẵn                   |
| Ảnh chung hoặc theo màu                                           | Gắn với chính Sản phẩm; ảnh của các món không thay ảnh Bộ vest    |
| Tồn kho                                                           | Quản lý riêng cho từng Biến thể; tạo Biến thể không phải nhập kho |

May đo không lưu size × màu dưới dạng Biến thể. Người mua chọn Phom; màu theo Vải. Áo vest/Bộ vest có Kiểu ve dùng chung, Sơ mi có Kiểu cổ dùng chung; những danh sách này không phải cấu hình riêng mới cho mỗi Sản phẩm.

### 3.2. Đăng bán, ngừng bán và bán lại mẫu

[Mở ảnh SVG](./assets/module-activity/product-publish.svg). Nguồn: US-803, BR-CAT-08/20/28/29.

```mermaid
flowchart TD
    A([Admin chọn Đăng bán hoặc Mở bán lại]) --> B{"Có ít nhất một Phương thức bán<br/>được bật và hợp lệ?"}
    B -- "Không" --> C["Báo dữ liệu còn thiếu<br/>Giữ nguyên trạng thái"]
    B -- "Có" --> D{"Có ít nhất 3 ảnh khác nhau<br/>gắn với chính Sản phẩm?"}
    D -- "Không" --> E["Yêu cầu bổ sung ảnh<br/>Giữ nguyên trạng thái"]
    D -- "Có" --> F["Chuyển sang Đang bán<br/>Giữ và dùng lại bộ ảnh đã có"]
    F --> G["Hiện trên storefront<br/>Hết tồn kho thì hiện nhãn Hết hàng"]
    G --> H{"Thao tác tiếp theo của Admin?"}
    H -- "Tiếp tục bán" --> G
    H -- "Ngừng bán" --> I["Chuyển sang Ngừng bán<br/>Giữ ảnh cũ gắn với mẫu"]
    I --> J["Không hiện trên storefront"]
    J --> K{"Muốn bán lại mẫu?"}
    K -- "Chưa" --> L([Giữ trạng thái Ngừng bán và bộ ảnh])
    K -- "Có" --> A
```

Điều kiện hợp lệ theo từng phương thức:

- **Hàng có sẵn, từng món:** có Biến thể `active`, cân nặng và Phom nếu Loại trang phục yêu cầu. Không bắt tồn kho lớn hơn 0 để đăng bán.
- **Hàng có sẵn, Bộ vest:** Áo vest và Quần âu liên kết đều `active`, Hàng có sẵn của chúng hợp lệ. Bộ vest không có cân nặng hoặc Biến thể riêng.
- **May đo:** có Giá từ hợp lệ và ít nhất một Vải đang hiện.
- **Ảnh:** ít nhất 3 ảnh khác nhau trên mỗi Sản phẩm, áp dụng cả mới/cũ, Hàng có sẵn/May đo/Bộ vest. Tính cả ảnh cũ, chung hoặc theo màu; không bắt 3 ảnh riêng cho mỗi màu.

Trước khi áp dụng quy tắc mới, rà soát Sản phẩm cũ và bổ sung đủ ảnh. Giữ nguyên trạng thái và ảnh trong lúc rà soát; không tự ngừng bán hàng loạt trong migration. Sau khi áp dụng, đăng bán và mở bán lại đều qua cùng bước kiểm tra.

## 4. Truy vết và trạng thái triển khai

| Module   | Nguồn nghiệp vụ                             | Theo dõi triển khai                                                                                                                                                                                                                                                                  |
| -------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth     | US-501/502/503/1001/1201/1202/1203, BR-AUTH | [Module Auth](../architecture/modules/auth.md); [Ticket 104: chuyển đổi dữ liệu cũ](../../supporting/plan/tasks/todo/104-legacy-auth-data-conversion.md)                                                                                                                             |
| Category | US-801, BR-CAT-10/16/17/18/19               | [Module Catalog](../architecture/modules/catalog.md); [Ticket 24](../../supporting/plan/tasks/done/24-category-content.md)                                                                                                                                                           |
| Product  | US-802/803/808, BR-CAT-20/28/29             | [Ticket 79](../../supporting/plan/tasks/todo/79-garment-type-fit-gender.md), [80](../../supporting/plan/tasks/todo/80-product-offerings-publish-rule.md), [81](../../supporting/plan/tasks/todo/81-fabrics-and-style-options.md), [83](../../supporting/plan/tasks/todo/83-suits.md) |

Sơ đồ Mermaid là bản nguồn để chỉnh sửa; SVG đi kèm được render từ các khối đó. Khi sửa sơ đồ phải render lại SVG tương ứng. Đây là cập nhật tài liệu; không thay code, migration hoặc dữ liệu thật.
