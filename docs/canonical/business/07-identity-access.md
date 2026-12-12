# 07. Định danh và truy cập: use-case, trạng thái, luồng

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).
> Tài liệu này vẽ lại bằng sơ đồ những gì đã ghi ở [02-actors-permissions.md](./02-actors-permissions.md), E5 và E12 của [03-user-stories.md](./03-user-stories.md), và mục 12 (`BR-AUTH-*`) của [04-business-rules.md](./04-business-rules.md). Khi sơ đồ và chữ lệch nhau, chữ ở các tài liệu đó thắng; sửa sơ đồ cho khớp.
> Sơ đồ kiến trúc và luồng token: [architecture/05-auth-security.md](../architecture/05-auth-security.md). Danh mục API hiện thực các use-case này (23 API, cái nào dùng chung): [architecture/modules/auth.md §4](../architecture/modules/auth.md#4-api-thiết-kế-mục-tiêu) và [user-profile.md §4](../architecture/modules/user-profile.md#4-api-thiết-kế-mục-tiêu).

## 1. Sơ đồ use-case

Hai bề mặt, mỗi bề mặt chỉ nhận đúng loại Tài khoản của nó (BR-AUTH-08). Google chỉ tham gia ở storefront.

```mermaid
flowchart LR
    visitor(["👤 Người chưa đăng nhập"])
    customer(["👤 Khách hàng"])
    google(["🌐 Google"])
    staff(["👤 Quản lý shop"])
    admin(["👤 Admin"])
    dev(["🛠 Dev"])

    subgraph SF["Storefront"]
        uc501(["Đăng ký và kích hoạt · US-501"])
        uc502a(["Đăng nhập email/mật khẩu · US-502"])
        uc502b(["Đăng nhập Google · US-502"])
        uc503(["Quên mật khẩu · US-503"])
        uc506(["Cập nhật hồ sơ · US-506"])
        uc509(["Lựa chọn email marketing · US-509"])
        uc507(["Đổi mật khẩu · US-507"])
        uc508(["Đăng xuất · US-508"])
    end

    subgraph BO["Back-office"]
        uc1201(["Nhận Lời mời và kích hoạt · US-1201"])
        uc1202(["Đăng nhập · US-1202"])
        uc1203(["Quên mật khẩu · US-1203"])
        uc1204(["Hồ sơ và đổi mật khẩu · US-1204"])
        uc1205(["Đăng xuất · US-1205"])
        uc1001(["Quản lý Tài khoản Quản lý shop · US-1001"])
    end

    cli(["Tạo Admin duy nhất · seed"])

    visitor --> uc501
    visitor --> uc502b
    customer --> uc502a
    customer --> uc502b
    customer --> uc503
    customer --> uc506
    customer --> uc509
    customer --> uc507
    customer --> uc508
    uc502b -.-> google

    staff --> uc1201
    staff --> uc1202
    staff --> uc1203
    staff --> uc1204
    staff --> uc1205
    admin --> uc1202
    admin --> uc1203
    admin --> uc1204
    admin --> uc1205
    admin --> uc1001

    dev --> cli
```

Ghi chú:

- Admin có mọi quyền của Quản lý shop (02 mục 3.2). Sơ đồ chỉ vẽ các use-case về định danh và truy cập.
- Tạo Admin là việc dev làm **một lần** khi triển khai, bằng seed `npm run db:seed` với email và mật khẩu ban đầu khai trong biến môi trường; không phải chức năng của back-office (02 mục 1). Đây là ngoại lệ duy nhất của việc đặt mật khẩu qua link.
- Quản lý Tài khoản Khách hàng (hồ sơ, sổ địa chỉ, xoá dữ liệu, xem và khoá ở back-office) ở [08-customer-account.md](./08-customer-account.md).

## 2. Trạng thái Tài khoản

### 2.1. Tài khoản Khách hàng

```mermaid
stateDiagram-v2
    [*] --> ChoKichHoat: Đăng ký (US-501)
    [*] --> HoatDong: Đăng nhập Google lần đầu (US-502 AC2)
    ChoKichHoat --> ChoKichHoat: Gửi lại Link kích hoạt (link cũ hết hiệu lực)
    ChoKichHoat --> HoatDong: Đặt mật khẩu từ Link kích hoạt
    ChoKichHoat --> HoatDong: Đăng nhập Google cùng email (US-502 AC3)
    ChoKichHoat --> VoHieuHoa: Quản lý shop hoặc Admin khoá (US-1302)
    HoatDong --> VoHieuHoa: Quản lý shop hoặc Admin khoá (US-1302)
    VoHieuHoa --> HoatDong: Mở khoá (đã có mật khẩu hoặc Google)
    VoHieuHoa --> ChoKichHoat: Mở khoá (chưa có mật khẩu, chưa có Google)
    ChoKichHoat --> DaAnDanh: Yêu cầu xoá dữ liệu hoàn thành (US-1101)
    HoatDong --> DaAnDanh: Yêu cầu xoá dữ liệu hoàn thành (US-1101)
    VoHieuHoa --> DaAnDanh: Yêu cầu xoá dữ liệu hoàn thành (US-1101)
    DaAnDanh --> [*]

    ChoKichHoat: Chờ kích hoạt
    HoatDong: Hoạt động
    VoHieuHoa: Vô hiệu hoá
    DaAnDanh: Đã ẩn danh
```

Đã ẩn danh là trạng thái cuối: email cũ không đăng ký lại được (BR-AUTH-09).

### 2.2. Tài khoản Quản lý shop

```mermaid
stateDiagram-v2
    [*] --> ChoKichHoat: Admin mời bằng email (US-1001)
    ChoKichHoat --> ChoKichHoat: Admin gửi lại Lời mời hoặc đổi email
    ChoKichHoat --> HoatDong: Đặt mật khẩu từ Lời mời (US-1201)
    HoatDong --> ChoKichHoat: Admin đổi email (mật khẩu cũ bị xoá)
    ChoKichHoat --> VoHieuHoa: Admin vô hiệu hoá
    HoatDong --> VoHieuHoa: Admin vô hiệu hoá
    VoHieuHoa --> HoatDong: Admin bật lại (đã có mật khẩu)
    VoHieuHoa --> ChoKichHoat: Admin bật lại (chưa có mật khẩu)
    VoHieuHoa --> VoHieuHoa: Admin đổi email (mật khẩu cũ bị xoá, không gửi Lời mời)

    ChoKichHoat: Chờ kích hoạt
    HoatDong: Hoạt động
    VoHieuHoa: Vô hiệu hoá
```

Đổi email không mở khoá: Tài khoản Vô hiệu hoá được đổi email vẫn Vô hiệu hoá, mật khẩu cũ bị xoá và không có Lời mời. Muốn cho vào lại, Admin bật lại (về Chờ kích hoạt vì đã hết mật khẩu) rồi gửi lại Lời mời. Chủ dự án chốt ngày 2026-12-10 (Ticket 97).

Tài khoản Admin chỉ có một trạng thái là Hoạt động: không bị vô hiệu hoá, không đổi email.

### 2.3. Lời mời

```mermaid
stateDiagram-v2
    [*] --> DangCho: Admin mời hoặc gửi lại
    DangCho --> DaChapNhan: Người được mời đặt mật khẩu
    DangCho --> HetHan: Quá 24 giờ (BR-AUTH-02)
    DangCho --> HetHan: Admin gửi lại, đổi email hoặc vô hiệu hoá
    DaChapNhan --> [*]
    HetHan --> [*]

    DangCho: Đang chờ
    DaChapNhan: Đã chấp nhận
    HetHan: Hết hạn
```

## 3. Luồng

### 3.1. Đăng ký và kích hoạt Tài khoản Khách hàng (US-501)

```mermaid
flowchart TD
    A["Người mua mở form đăng ký"] --> B["Nhập email, họ tên, đồng ý xử lý dữ liệu và chọn riêng email marketing nếu muốn (CMP-01/03)"]
    B --> C{"Email đã thuộc Tài khoản nào?"}
    C -- "Chưa" --> D["Tạo Tài khoản Chờ kích hoạt, lưu riêng hai lựa chọn (CMP-02/03)"]
    D --> E["Gửi Link kích hoạt"]
    C -- "Khách hàng Chờ kích hoạt" --> E
    C -- "Khách hàng Hoạt động hoặc Vô hiệu hoá, Tài khoản nội bộ" --> F["Gửi thư báo có người thử đăng ký bằng email này"]
    C -- "Email của Tài khoản Đã ẩn danh (BR-AUTH-09)" --> G
    E --> G["Hiện: Kiểm tra email để kích hoạt tài khoản"]
    F --> G
    G --> H["Người mua mở Link kích hoạt"]
    H --> I{"Link còn hiệu lực?"}
    I -- "Không" --> J["Báo Link không còn hiệu lực, cho gửi lại"]
    J --> E
    I -- "Có" --> DY{"Có Bằng chứng đồng ý?"}
    DY -- "Có" --> K["Đặt mật khẩu, nhập hai lần (BR-AUTH-03)"]
    DY -- "Thiếu" --> CB["Hiện chính sách, checkbox không tick sẵn"]
    CB --> YN{"Đã tick đồng ý?"}
    YN -- "Chưa" --> CB
    YN -- "Có: ghi bằng chứng cùng bước kích hoạt" --> K
    K --> L["Tài khoản Hoạt động, email đã xác thực"]
    L --> N["Đăng nhập luôn"]
```

Các nhánh tại bước C đều dẫn tới cùng một thông báo ở bước G (BR-AUTH-01). Đăng ký lại cho Tài khoản đã có chỉ gửi link, không ghi đè hồ sơ hoặc tạo Bằng chứng đồng ý thay chủ Tài khoản. Khi thiếu đồng ý, link chưa bị dùng, Tài khoản chưa kích hoạt và chưa cấp phiên. Client chỉ gửi `consent`; Backend ghi phiên bản chính sách đang hiệu lực lúc ghi (ADR 0030).

### 3.2. Đăng nhập Google trên storefront (US-502)

```mermaid
flowchart TD
    A["Người mua chọn Đăng nhập Google"] --> B["Google xác nhận email"]
    B --> C{"Email thuộc Tài khoản nào?"}
    C -- "Tài khoản nội bộ" --> X["Lỗi chung (BR-AUTH-08)"]
    C -- "Chưa có" --> D["Xin đồng ý xử lý dữ liệu; thu riêng câu trả lời tự nguyện về email marketing (CMP-01/03)"]
    D --> E["Tạo Tài khoản Khách hàng Hoạt động, lưu riêng lựa chọn (CMP-02/03)"]
    C -- "Khách hàng Chờ kích hoạt" --> P{"Có Bằng chứng đồng ý xử lý dữ liệu?"}
    P -- "Có" --> F["Liên kết Google, chuyển Hoạt động, Link kích hoạt cũ hết hiệu lực"]
    P -- "Thiếu" --> PD["Hiện chính sách và checkbox sau khi Google đã xác minh"]
    PD --> PY{"Đã tick đồng ý?"}
    PY -- "Chưa" --> PD
    PY -- "Có: ghi bằng chứng cùng giao dịch" --> F
    C -- "Khách hàng Hoạt động" --> G["Liên kết Google"]
    G --> M{"Đã có lựa chọn email marketing?"}
    M -- "Chưa" --> N["Hỏi lựa chọn riêng, không bắt buộc; lưu câu trả lời (US-509)"]
    M -- "Rồi" --> I
    N --> I
    C -- "Khách hàng Vô hiệu hoá, hoặc email của Tài khoản Đã ẩn danh" --> X
    E --> I["Đăng nhập"]
    F --> M
    G --> M
```

Thiếu đồng ý xử lý dữ liệu thì không liên kết Google, đổi Trạng thái, thu hồi Link kích hoạt hoặc cấp Phiên. Tài khoản Hoạt động không bị bắt đồng ý xử lý dữ liệu lại hàng loạt; nếu lần liên kết Google đầu tiên chưa có lựa chọn marketing thì hỏi riêng theo US-509 (ADR 0026).

### 3.3. Mời và kích hoạt Quản lý shop (US-1001, US-1201)

```mermaid
sequenceDiagram
    actor Admin
    participant BO as Back-office
    participant Mail as Email
    actor QL as Quản lý shop

    Admin->>BO: Nhập email người được mời
    alt Email đã thuộc một Tài khoản
        BO-->>Admin: Email đã được sử dụng
    else Email mới
        BO->>BO: Tạo Tài khoản Chờ kích hoạt, Lời mời Đang chờ
        BO->>Mail: Gửi Lời mời (dùng một lần, 24 giờ)
        BO-->>Admin: Đã gửi Lời mời
        Mail-->>QL: Thư mời
        QL->>BO: Mở Lời mời
        alt Lời mời còn hiệu lực
            QL->>BO: Đặt mật khẩu (BR-AUTH-03)
            BO->>BO: Tài khoản Hoạt động, Lời mời Đã chấp nhận
            BO-->>QL: Vào back-office, họ tên chưa có thì hiện email
        else Hết hạn hoặc đã bị thay
            BO-->>QL: Lời mời không còn hiệu lực, liên hệ Admin
        end
    end
```

### 3.4. Đăng nhập email và mật khẩu (US-502, US-1202)

```mermaid
flowchart TD
    A["Nhập email và mật khẩu trên một bề mặt"] --> B{"Tài khoản Hoạt động, mật khẩu đúng?"}
    B -- "Không" --> X["Email hoặc mật khẩu không đúng"]
    B -- "Có" --> C{"Loại Tài khoản đúng bề mặt? (BR-AUTH-08)"}
    C -- "Không" --> X
    C -- "Có" --> D["Tạo Phiên đăng nhập (BR-AUTH-05)"]
```

Sai mật khẩu nhiều lần không khoá Tài khoản (BR-AUTH-07). Mọi nhánh lỗi dùng cùng một thông báo để không lộ trạng thái Tài khoản (BR-AUTH-01).

### 3.5. Quên mật khẩu (US-503, US-1203)

```mermaid
flowchart TD
    A["Nhập email"] --> B["Luôn hiện: Nếu email tồn tại, chúng tôi đã gửi hướng dẫn"]
    A --> C{"Trạng thái Tài khoản"}
    C -- "Hoạt động" --> D["Gửi link đặt lại (1 lần, 1 giờ, BR-AUTH-04)"]
    C -- "Khách hàng Chờ kích hoạt" --> E["Gửi Link kích hoạt mới"]
    C -- "Không có, Vô hiệu hoá, Đã ẩn danh, nội bộ Chờ kích hoạt" --> F["Không gửi gì"]
    D --> G["Đặt mật khẩu mới"]
    G --> H["Mọi Phiên đăng nhập cũ mất hiệu lực (BR-AUTH-06)"]
```

### 3.6. Đổi mật khẩu và đăng xuất (US-507, US-508, US-1204, US-1205)

```mermaid
flowchart TD
    A["Đang đăng nhập"] --> B{"Thao tác"}
    B -- "Đổi mật khẩu" --> C{"Mật khẩu hiện tại đúng?"}
    C -- "Không" --> C1["Không đổi"]
    C -- "Có" --> C2["Lưu mật khẩu mới, giữ Phiên này, thu hồi mọi Phiên khác"]
    B -- "Đăng xuất" --> D["Kết thúc Phiên trên thiết bị này"]
    B -- "Đăng xuất mọi thiết bị" --> E["Kết thúc mọi Phiên của Tài khoản"]
```

## 4. Mô hình khái niệm

Các thực thể nghiệp vụ của định danh và truy cập, chỉ ghi thuộc tính nghiệp vụ. Cột và bảng: [architecture/11-database.md](../architecture/11-database.md).

```mermaid
classDiagram
    class TaiKhoan["Tài khoản"] {
        email (duy nhất)
        họ tên
        loại: Khách hàng | Quản lý shop | Admin
        Trạng thái Tài khoản
        có mật khẩu?
        email đã xác thực?
    }
    class LoiMoi["Lời mời"] {
        trạng thái: Đang chờ | Đã chấp nhận | Hết hạn
        hết hạn sau 24 giờ
    }
    class LinkKichHoat["Link kích hoạt"] {
        dùng một lần
        hết hạn sau 24 giờ
    }
    class LinkDatLai["Link đặt lại mật khẩu"] {
        dùng một lần
        hết hạn sau 1 giờ
    }
    class Phien["Phiên đăng nhập"] {
        thiết bị
        hết hạn sau 7 ngày không dùng
    }
    class LienKetGoogle["Liên kết Google"] {
        tài khoản Google
    }
    class DongY["Đồng ý xử lý dữ liệu"] {
        thời điểm
        phiên bản chính sách
        kênh: đăng ký (form hoặc Google) | checkout | trong tài khoản
    }
    class Khoa["Lần khoá"] {
        người khoá
        thời điểm
        lý do
    }

    TaiKhoan "1" --> "0..*" LoiMoi : Quản lý shop
    TaiKhoan "1" --> "0..1" LinkKichHoat : Khách hàng, còn hiệu lực
    TaiKhoan "1" --> "0..1" LinkDatLai : còn hiệu lực
    TaiKhoan "1" --> "0..*" Phien
    TaiKhoan "1" --> "0..1" LienKetGoogle : Khách hàng
    TaiKhoan "1" --> "0..*" DongY : Khách hàng
    TaiKhoan "1" --> "0..*" Khoa : Quản lý shop, Khách hàng
```

- Mỗi Tài khoản có nhiều nhất một Link kích hoạt và một Link đặt lại còn hiệu lực; gửi link mới thì link cũ hết hiệu lực (BR-AUTH-02).
- Lời mời cũ giữ lại để danh sách Tài khoản nội bộ hiện trạng thái Lời mời (US-1001 AC3).
- Lần khoá của Quản lý shop và của Khách hàng là cùng một khái niệm; Khách hàng bắt buộc có lý do (02 mục 4).

## 5. Email của luồng định danh

| Thư                   | Gửi khi                                                                               | Người nhận               | Ngôn ngữ                                                               | Nội dung chính                                                               |
| --------------------- | ------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Link kích hoạt        | Đăng ký (US-501), gửi lại, quên mật khẩu khi còn Chờ kích hoạt (US-503 AC2)           | Khách hàng Chờ kích hoạt | Theo storefront lúc đăng ký, sau đó theo ngôn ngữ đã chọn (BR-AUTH-10) | Link đặt mật khẩu, hạn 24 giờ                                                |
| Có người thử đăng ký  | Đăng ký bằng email đã thuộc Tài khoản Hoạt động, Vô hiệu hoá hoặc nội bộ (US-501 AC3) | Chủ email                | Ngôn ngữ của Tài khoản; Tài khoản nội bộ: tiếng Việt                   | Báo có người vừa thử đăng ký; bỏ qua nếu không phải mình; link quên mật khẩu |
| Lời mời               | Admin mời, gửi lại, đổi email, bật lại khi chưa có mật khẩu (US-1001)                 | Quản lý shop             | Tiếng Việt                                                             | Link đặt mật khẩu back-office, hạn 24 giờ                                    |
| Link đặt lại mật khẩu | Quên mật khẩu, Tài khoản Hoạt động (US-503, US-1203)                                  | Mọi loại Tài khoản       | Khách hàng: ngôn ngữ đã chọn; nội bộ: tiếng Việt                       | Link mở trang của đúng bề mặt, hạn 1 giờ                                     |

Không có thư nào khi: khoá hoặc mở khoá Tài khoản, đổi mật khẩu, đăng xuất, hoặc mọi thao tác trên email của Tài khoản Đã ẩn danh.

## 6. Truy vết

| Story   | Quy tắc                                        | Sơ đồ         |
| ------- | ---------------------------------------------- | ------------- |
| US-501  | BR-AUTH-01, 02, 03, 09, 10, 11; CMP-01, 02, 03 | 2.1, 3.1, 5   |
| US-502  | BR-AUTH-01, 05, 07, 08, 09, 11; CMP-01, 02, 03 | 2.1, 3.2, 3.4 |
| US-509  | CMP-02, CMP-03                                 | 1, 3.1, 3.2   |
| US-503  | BR-AUTH-01, 04, 06                             | 3.5           |
| US-507  | BR-AUTH-03, 06                                 | 3.6           |
| US-508  | BR-AUTH-06                                     | 3.6           |
| US-1001 | BR-AUTH-02, 06                                 | 2.2, 2.3, 3.3 |
| US-1201 | BR-AUTH-02, 03                                 | 2.2, 2.3, 3.3 |
| US-1202 | BR-AUTH-01, 05, 07, 08                         | 3.4           |
| US-1203 | BR-AUTH-01, 04, 06                             | 3.5           |
| US-1204 | BR-AUTH-03, 06                                 | 3.6           |
| US-1205 | BR-AUTH-06                                     | 3.6           |
| US-1101 | BR-AUTH-09                                     | 2.1           |
| US-1302 | BR-AUTH-01, 06                                 | 2.1           |
