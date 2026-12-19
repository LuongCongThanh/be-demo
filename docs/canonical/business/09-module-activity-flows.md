# 09. Sơ đồ hoạt động Auth, Category và Product

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)).
> Đây là luồng nghiệp vụ mục tiêu, không phải xác nhận toàn bộ API đã triển khai. Quy tắc gốc ở [03-user-stories.md](./03-user-stories.md), [04-business-rules.md](./04-business-rules.md) và [07-identity-access.md](./07-identity-access.md).

Tài liệu vẽ luồng Category và Product; với Auth chỉ ghi lưu ý và dẫn tới sơ đồ ở `07`. Đổi trả được bàn riêng. Yêu cầu xoá/ẩn danh dữ liệu vẫn thuộc MVP theo US-1101 và CMP-05, nhưng không nằm trong các sơ đồ ở tài liệu này; luồng nằm tại [08-customer-account.md](./08-customer-account.md).

Các tên trường trong phần Product mô tả dữ liệu nghiệp vụ; không phải hợp đồng request mới. Loại trang phục và Phom đã có (Ticket 79); Phương thức bán và điều kiện đăng bán mới đã có (Ticket 80), trừ danh sách và tìm kiếm Storefront cho Sản phẩm chỉ May đo (Ticket 122); Vải, Kiểu ve, Kiểu cổ đã có (Ticket 81); Bộ vest đã có (Ticket 83), trừ danh sách và tìm kiếm Storefront (Ticket 122).

## 1. Auth

Sơ đồ Auth chỉ nằm ở [07-identity-access.md §3](./07-identity-access.md#3-luồng); mục này không vẽ lại, chỉ ghi điểm cần lưu ý cho từng luồng.

| Luồng                                                                   | Sơ đồ                                                                                                                                                              | Lưu ý                                                                                                                                                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách hàng đăng ký bằng email và kích hoạt (US-501)                     | [07 §3.1](./07-identity-access.md#31-đăng-ký-và-kích-hoạt-tài-khoản-khách-hàng-us-501)                                                                             | Không nhập mật khẩu ở form đăng ký. Chưa bổ sung đồng ý thì không dùng link, không kích hoạt và không cấp Phiên. Các nhánh email đã có không trả lỗi công khai tiết lộ tài khoản.                 |
| Khách hàng đăng nhập Google (US-502)                                    | [07 §3.2](./07-identity-access.md#32-đăng-nhập-google-trên-storefront-us-502)                                                                                      | Google không dùng cho back-office. Thiếu đồng ý xử lý dữ liệu thì không liên kết, kích hoạt hoặc cấp Phiên.                                                                                       |
| Mời Quản lý shop và đăng nhập bằng mật khẩu (US-1001, US-1201, US-1202) | [07 §3.3](./07-identity-access.md#33-mời-và-kích-hoạt-quản-lý-shop-us-1001-us-1201), [§3.4](./07-identity-access.md#34-đăng-nhập-email-và-mật-khẩu-us-502-us-1202) | Chỉ Admin tạo Category và Product; Quản lý shop không có quyền ghi hai nhóm này. Bật lại Quản lý shop chưa có mật khẩu không tự gửi thư; Admin gửi lại Lời mời bằng thao tác riêng (US-1001 AC6). |
| Quên mật khẩu (US-503, US-1203)                                         | [07 §3.5](./07-identity-access.md#35-quên-mật-khẩu-us-503-us-1203)                                                                                                 | Khách hàng chỉ đăng nhập Google cũng dùng luồng này để đặt mật khẩu lần đầu.                                                                                                                      |
| Đổi mật khẩu và đăng xuất (US-507, US-508, US-1204, US-1205)            | [07 §3.6](./07-identity-access.md#36-đổi-mật-khẩu-và-đăng-xuất-us-507-us-508-us-1204-us-1205)                                                                      | Đổi mật khẩu giữ Phiên hiện tại, thu hồi các Phiên khác; đăng xuất mọi thiết bị thu hồi tất cả.                                                                                                   |

## 2. Category: tạo Danh mục

Nguồn: US-801, BR-CAT-10/16/17/18/19/30/32 và [Category content](../architecture/modules/catalog.md#10-bản-dịch-và-ảnh-danh-mục-đã-triển-khai).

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

- Thứ tự mặc định là 0, cờ hiển thị mặc định bật (giá trị mặc định của schema hiện tại, [`categories`](../architecture/11-database.md)). Không phải đợi ảnh hoặc bản dịch để lưu Danh mục.
- Slug cố định sau khi tạo; đổi tên hoặc đổi cha không đổi slug. Trùng slug lúc tạo bị từ chối.
- Cha bị ẩn làm cả nhánh không hiện; điều đó không tự ngừng bán Sản phẩm thuộc nhánh. Danh mục không mang Giới tính; Giới tính là thuộc tính của Sản phẩm.
- Quy tắc đích đã chốt: chỉ gán Sản phẩm vào Danh mục lá. Không thêm/chuyển con vào Danh mục đang có Sản phẩm gán trực tiếp ở bất kỳ trạng thái; Admin phải gán lại trước (BR-CAT-32). Code hiện tại chưa áp dụng hai ràng buộc này.
- Admin được chọn Danh mục lá đang ẩn, kể cả do tổ tiên bị ẩn (BR-CAT-32.1); điều này không tự ẩn Sản phẩm đang bán khỏi danh sách/tìm kiếm chung. Trước khi bật ràng buộc lá, rà soát và gán lại thủ công Sản phẩm cũ đang thuộc cha nếu có (BR-CAT-32.2).
- `npm run db:seed` tạo cây Danh mục mặc định theo BR-CAT-30: năm nhóm gốc Bộ vest, Áo, Quần, Giày, Phụ kiện ([Ticket 120](../../supporting/plan/tasks/done/120-default-category-tree-seed.md)); chức năng Nhóm giới thiệu theo BR-CAT-31 thuộc giai đoạn sau.

## 3. Product

### 3.1. Tạo Nháp và bổ sung dữ liệu

Nguồn: US-802/808, BR-CAT-02/05/06/14/20/21/22/25/26/28/32.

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

Nguồn: US-803, BR-CAT-08/20/28/29.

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

| Module   | Nguồn nghiệp vụ                                               | Theo dõi triển khai                                                                                                                                                                                                                                                                              |
| -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth     | US-501/502/503/1001/1201/1202/1203, BR-AUTH                   | [Module Auth](../architecture/modules/auth.md); [Ticket 104: chuyển đổi dữ liệu cũ](../../supporting/plan/tasks/todo/104-legacy-auth-data-conversion.md)                                                                                                                                         |
| Category | US-801, BR-CAT-10/16/17/18/19/30/32                           | [Module Catalog](../architecture/modules/catalog.md); [Ticket 24](../../supporting/plan/tasks/done/24-category-content.md); [Ticket 118](../../supporting/plan/tasks/done/118-category-tree-leaf-only.md)                                                                                        |
| Product  | US-802/803/808, BR-CAT-02/05/06/08/14/20/21/22/25/26/28/29/32 | [Ticket 79](../../supporting/plan/tasks/done/79-garment-type-fit-gender-size-charts.md), [80](../../supporting/plan/tasks/done/80-product-offerings-publish-rule.md), [81](../../supporting/plan/tasks/done/81-fabrics-and-style-options.md), [83](../../supporting/plan/tasks/done/83-suits.md) |

Sơ đồ Mermaid là bản nguồn duy nhất; GitHub render trực tiếp, không lưu ảnh xuất riêng. Đây là cập nhật tài liệu; không thay code, migration hoặc dữ liệu thật.
