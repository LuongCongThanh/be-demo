# 07. Định danh và truy cập: use-case, trạng thái, luồng

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).
> Tài liệu này vẽ lại bằng sơ đồ những gì đã ghi ở [02-actors-permissions.md](./02-actors-permissions.md), E5 và E12 của [03-user-stories.md](./03-user-stories.md), và mục 12 (`BR-AUTH-*`) của [04-business-rules.md](./04-business-rules.md). Khi sơ đồ và chữ lệch nhau, chữ ở các tài liệu đó thắng; sửa sơ đồ cho khớp.
> Sơ đồ kiến trúc và luồng token: [architecture/05-auth-security.md](../architecture/05-auth-security.md). Danh mục API hiện thực các use-case này (19 API, cái nào dùng chung): [architecture/modules/identity.md §4](../architecture/modules/identity.md#4-api-thiết-kế-mục-tiêu).

## 1. Sơ đồ use-case

Hai bề mặt, mỗi bề mặt chỉ nhận đúng loại Tài khoản của nó (BR-AUTH-08). Google chỉ tham gia ở storefront.

```mermaid
flowchart LR
    guest(["👤 Khách vãng lai"])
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

    cli(["Tạo Admin duy nhất · CLI"])

    guest --> uc501
    guest --> uc502b
    customer --> uc502a
    customer --> uc502b
    customer --> uc503
    customer --> uc506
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
- Tạo Admin là việc dev làm **một lần** khi triển khai, không phải chức năng của back-office (02 mục 1).

## 2. Trạng thái Tài khoản

### 2.1. Tài khoản Khách hàng

```mermaid
stateDiagram-v2
    [*] --> ChoKichHoat: Đăng ký (US-501)
    [*] --> HoatDong: Đăng nhập Google lần đầu (US-502 AC2)
    ChoKichHoat --> ChoKichHoat: Gửi lại Link kích hoạt (link cũ hết hiệu lực)
    ChoKichHoat --> HoatDong: Đặt mật khẩu từ Link kích hoạt
    ChoKichHoat --> HoatDong: Đăng nhập Google cùng email (US-502 AC3)
    HoatDong --> DaAnDanh: Yêu cầu xoá dữ liệu hoàn thành (US-1101)
    DaAnDanh --> [*]

    ChoKichHoat: Chờ kích hoạt
    HoatDong: Hoạt động
    DaAnDanh: Đã ẩn danh
```

### 2.2. Tài khoản Quản lý shop

```mermaid
stateDiagram-v2
    [*] --> ChoKichHoat: Admin mời bằng email (US-1001)
    ChoKichHoat --> ChoKichHoat: Admin gửi lại Lời mời
    ChoKichHoat --> HoatDong: Đặt mật khẩu từ Lời mời (US-1201)
    HoatDong --> ChoKichHoat: Admin đổi email (mật khẩu cũ bị xoá)
    ChoKichHoat --> VoHieuHoa: Admin vô hiệu hoá
    HoatDong --> VoHieuHoa: Admin vô hiệu hoá
    VoHieuHoa --> HoatDong: Admin bật lại (đã có mật khẩu)
    VoHieuHoa --> ChoKichHoat: Admin bật lại (chưa có mật khẩu)

    ChoKichHoat: Chờ kích hoạt
    HoatDong: Hoạt động
    VoHieuHoa: Vô hiệu hoá
```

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
    A["Người mua mở form đăng ký"] --> B["Nhập email, họ tên, tick đồng ý (CMP-01)"]
    B --> C{"Email đã thuộc Tài khoản nào?"}
    C -- "Chưa" --> D["Tạo Tài khoản Chờ kích hoạt, lưu bằng chứng đồng ý (CMP-02)"]
    D --> E["Gửi Link kích hoạt"]
    C -- "Khách hàng Chờ kích hoạt" --> E
    C -- "Khách hàng Hoạt động hoặc Tài khoản nội bộ" --> F["Gửi thư báo có người thử đăng ký bằng email này"]
    E --> G["Hiện: Kiểm tra email để kích hoạt tài khoản"]
    F --> G
    G --> H["Người mua mở Link kích hoạt"]
    H --> I{"Link còn hiệu lực?"}
    I -- "Không" --> J["Báo Link không còn hiệu lực, cho gửi lại"]
    J --> E
    I -- "Có" --> K["Đặt mật khẩu, nhập hai lần (BR-AUTH-03)"]
    K --> L["Tài khoản Hoạt động, email đã xác thực"]
    L --> M["Gắn đơn vãng lai cùng email (BR-ORD-08)"]
    M --> N["Đăng nhập luôn"]
```

Các nhánh tại bước C đều dẫn tới cùng một thông báo ở bước G (BR-AUTH-01).

### 3.2. Đăng nhập Google trên storefront (US-502)

```mermaid
flowchart TD
    A["Người mua chọn Đăng nhập Google"] --> B["Google xác nhận email"]
    B --> C{"Email thuộc Tài khoản nào?"}
    C -- "Tài khoản nội bộ" --> X["Lỗi chung (BR-AUTH-08)"]
    C -- "Chưa có" --> D["Hỏi đồng ý xử lý dữ liệu (CMP-01)"]
    D --> E["Tạo Tài khoản Khách hàng Hoạt động"]
    C -- "Khách hàng Chờ kích hoạt" --> F["Liên kết Google, chuyển Hoạt động, Link kích hoạt cũ hết hiệu lực"]
    C -- "Khách hàng Hoạt động" --> G["Liên kết Google"]
    C -- "Khách hàng Đã ẩn danh" --> X
    E --> H["Gắn đơn vãng lai cùng email (BR-ORD-08)"]
    F --> H
    G --> I["Đăng nhập"]
    H --> I
```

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
    C -- "Không có, Vô hiệu hoá, nội bộ Chờ kích hoạt" --> F["Không gửi gì"]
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

## 4. Truy vết

| Story   | Quy tắc                                   | Sơ đồ         |
| ------- | ----------------------------------------- | ------------- |
| US-501  | BR-AUTH-01, 02, 03; BR-ORD-08; CMP-01, 02 | 2.1, 3.1      |
| US-502  | BR-AUTH-01, 05, 07, 08; BR-ORD-08; CMP-01 | 2.1, 3.2, 3.4 |
| US-503  | BR-AUTH-01, 04, 06                        | 3.5           |
| US-507  | BR-AUTH-03, 06                            | 3.6           |
| US-508  | BR-AUTH-06                                | 3.6           |
| US-1001 | BR-AUTH-02, 06                            | 2.2, 2.3, 3.3 |
| US-1201 | BR-AUTH-02, 03                            | 2.2, 2.3, 3.3 |
| US-1202 | BR-AUTH-01, 05, 07, 08                    | 3.4           |
| US-1203 | BR-AUTH-01, 04, 06                        | 3.5           |
| US-1204 | BR-AUTH-03, 06                            | 3.6           |
| US-1205 | BR-AUTH-06                                | 3.6           |
