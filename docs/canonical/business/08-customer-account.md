# 08. Tài khoản Khách hàng: use-case, mô hình, luồng

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).
> Tài liệu này vẽ lại bằng sơ đồ những gì đã ghi ở [02-actors-permissions.md](./02-actors-permissions.md), E5, E11 và E13 của [03-user-stories.md](./03-user-stories.md), [04-business-rules.md](./04-business-rules.md) và [06-compliance.md](./06-compliance.md). Khi sơ đồ và chữ lệch nhau, chữ ở các tài liệu đó thắng; sửa sơ đồ cho khớp.
> Đăng ký, đăng nhập, mật khẩu và Phiên đăng nhập ở [07-identity-access.md](./07-identity-access.md). Tài liệu này lo phần còn lại của một Tài khoản Khách hàng: hồ sơ, sổ địa chỉ, ngôn ngữ, xoá dữ liệu, và việc Quản lý shop xem và khoá Khách hàng.

## 1. Sơ đồ use-case

```mermaid
flowchart LR
    customer(["👤 Khách hàng"])
    locked(["👤 Chủ Tài khoản Chờ kích hoạt hoặc Vô hiệu hoá"])
    staff(["👤 Quản lý shop"])
    admin(["👤 Admin"])

    subgraph SF["Storefront"]
        uc504(["Sổ địa chỉ · US-504"])
        uc505(["Chọn ngôn ngữ · US-505"])
        uc506(["Cập nhật hồ sơ · US-506"])
        uc1101a(["Gửi Yêu cầu xoá dữ liệu · US-1101"])
    end

    support(["Gửi Yêu cầu xoá dữ liệu qua kênh hỗ trợ · US-1101"])

    subgraph BO["Back-office"]
        uc1301(["Xem Khách hàng · US-1301"])
        uc1302(["Khoá và mở khoá Tài khoản Khách hàng · US-1302"])
        uc1101b(["Xử lý Yêu cầu xoá dữ liệu · US-1101"])
    end

    customer --> uc504
    customer --> uc505
    customer --> uc506
    customer --> uc1101a
    locked --> support
    staff --> uc1301
    staff --> uc1302
    staff --> uc1101b
    admin --> uc1301
    admin --> uc1302
    admin --> uc1101b
    support -.-> uc1101b
```

Ghi chú:

- Khách hàng Chờ kích hoạt hoặc bị Vô hiệu hoá không đăng nhập được, nên gửi Yêu cầu xoá dữ liệu qua kênh hỗ trợ (US-1101 AC1).
- Đổi mật khẩu và đăng xuất của Khách hàng ở [07 §3.6](./07-identity-access.md#36-đổi-mật-khẩu-và-đăng-xuất-us-507-us-508-us-1204-us-1205).
- MVP không cho Khách hàng tự đổi email (US-506 AC2) và không có chặn theo số điện thoại.
- Yêu cầu xoá của Tài khoản bao phủ các Đơn hàng đã gắn với Tài khoản đó. Đơn hàng lịch sử chưa gắn Tài khoản không được tự gán; Quản lý shop xử lý qua hỗ trợ theo CMP-05.9, chỉ gom các hồ sơ đã xác minh thuộc cùng người yêu cầu.

## 2. Trạng thái

### 2.1. Tài khoản Khách hàng

Sơ đồ duy nhất ở [07 §2.1](./07-identity-access.md#21-tài-khoản-khách-hàng), gồm cả các chuyển trạng thái thuộc tài liệu này: khoá và mở khoá (US-1302, luồng ở §4.1), ẩn danh (US-1101, luồng ở §4.2).

### 2.2. Yêu cầu xoá dữ liệu

```mermaid
stateDiagram-v2
    [*] --> Cho: Khách hàng gửi trong tài khoản (coi như đã xác minh)
    [*] --> ChoXacMinh: Quản lý shop ghi nhận yêu cầu qua kênh hỗ trợ
    ChoXacMinh --> Cho: Xác minh đúng người yêu cầu
    ChoXacMinh --> TuChoi: Xác minh thất bại, nhập lý do (CMP-05.8)
    Cho --> DangXuLy: Quản lý shop bắt đầu xử lý, khi mọi Đơn hàng liên quan ở trạng thái cuối và không còn Hoàn tiền chờ
    DangXuLy --> DangXuLy: Một bước ẩn danh lỗi, thử lại
    DangXuLy --> HoanTat: Mọi bước ẩn danh bắt buộc thành công
    HoanTat --> [*]
    TuChoi --> [*]

    ChoXacMinh: Chờ xác minh
    Cho: Chờ
    DangXuLy: Đang xử lý
    HoanTat: Hoàn tất
    TuChoi: Từ chối
```

Theo CMP-05: không báo Hoàn tất khi còn bước lỗi. Từ chối là trạng thái cuối; người yêu cầu gửi yêu cầu mới được (US-1101 AC6). Yêu cầu áp cho mọi Đơn hàng của Tài khoản đó (CMP-05.7).

## 3. Mô hình khái niệm

Tài khoản, Phiên đăng nhập, Đồng ý xử lý dữ liệu và Lần khoá ở [07 §4](./07-identity-access.md#4-mô-hình-khái-niệm). Dưới đây là phần riêng của Khách hàng.

```mermaid
classDiagram
    class TaiKhoan["Tài khoản Khách hàng"] {
        email
        họ tên
        số điện thoại
        ngôn ngữ giao diện: vi | en
        ngôn ngữ email: vi | en
        Trạng thái Tài khoản
    }
    class DiaChi["Địa chỉ"] {
        họ tên người nhận
        số điện thoại
        địa chỉ chi tiết, phường/xã, tỉnh/thành
        mặc định?
    }
    class YeuCauXoa["Yêu cầu xoá dữ liệu"] {
        kênh: trong tài khoản | hỗ trợ
        người xác minh (khi qua hỗ trợ)
        trạng thái: Chờ xác minh | Chờ | Đang xử lý | Hoàn tất | Từ chối
        lý do từ chối
        thời điểm nhận
        thời điểm hoàn tất
    }
    class HoSoDonDaXacMinh["Hồ sơ Đơn hàng lịch sử đã xác minh"] {
        mã đơn khớp
        số điện thoại lúc đặt khớp
        loại chi tiết đối chiếu
        chi tiết đối chiếu khớp
        người xác minh
        thời điểm xác minh
    }
    class LichSuTruyCap["Lịch sử truy cập"] {
        người xem: Quản lý shop | Admin
        thời điểm
        loại: chi tiết Khách hàng | chi tiết Đơn hàng | tìm theo số điện thoại
        HMAC số điện thoại đã tìm
    }
    class DonHang["Đơn hàng"]
    class Khoa["Lần khoá"]

    TaiKhoan "1" --> "0..*" DiaChi
    TaiKhoan "0..1" --> "0..*" DonHang : đặt (BR-ORD-12; null chỉ ở đơn lịch sử)
    TaiKhoan "0..1" --> "0..*" YeuCauXoa : Tài khoản chủ thể (null với hồ sơ lịch sử)
    YeuCauXoa "1" --> "0..*" HoSoDonDaXacMinh : phạm vi hỗ trợ
    DonHang "1" --> "0..*" HoSoDonDaXacMinh : hồ sơ đã xác minh
    TaiKhoan "1" --> "0..*" Khoa
    LichSuTruyCap "0..*" --> "0..1" TaiKhoan : dữ liệu của ai
    LichSuTruyCap "0..*" --> "0..1" DonHang : đơn được xem
```

- Lịch sử truy cập ghi dữ liệu của Người mua, không chỉ của Khách hàng, và luôn cho biết đã xem dữ liệu của ai (US-1102 AC1, CMP-07): mở chi tiết Khách hàng thì trỏ tới Tài khoản; mở chi tiết Đơn hàng thì trỏ tới Đơn hàng và Tài khoản đã đặt đơn; tìm theo số điện thoại thì lưu HMAC của số đã tìm, không lưu số thô.
- Đơn hàng lịch sử chưa gắn Tài khoản được giữ nguyên; yêu cầu hỗ trợ ẩn danh hồ sơ đã xác minh theo CMP-05.9, không gán chủ và không suy rộng từ số điện thoại.
- Nếu cùng một người có đơn đã gắn Tài khoản và đơn lịch sử chưa gắn, gửi hai yêu cầu riêng: yêu cầu trong Tài khoản cho đơn đã gắn, yêu cầu hỗ trợ cho các đơn lịch sử. Chỉ đơn vượt qua từng bước xác minh được đưa vào phạm vi; nếu một số đơn không đạt, loại riêng và tiếp tục với các đơn đạt. Nếu không có đơn nào đạt, từ chối yêu cầu với lý do.
- Yêu cầu xoá dữ liệu ghi thời điểm nhận và thời điểm hoàn tất (CMP-06).
- Mỗi Tài khoản có nhiều nhất một Địa chỉ mặc định; chọn mặc định mới thì địa chỉ cũ thôi là mặc định (US-504).
- Sau khi ẩn danh, Tài khoản chỉ còn hash của email (BR-AUTH-09); họ tên, số điện thoại và sổ địa chỉ bị ẩn danh hoặc xoá (CMP-05).

## 4. Luồng

### 4.1. Khoá và mở khoá Tài khoản Khách hàng (US-1302)

```mermaid
flowchart TD
    A["Quản lý shop mở chi tiết Khách hàng (ghi lịch sử, CMP-07)"] --> B{"Trạng thái Tài khoản"}
    B -- "Chờ kích hoạt, Hoạt động" --> C["Bấm Khoá, nhập lý do bắt buộc"]
    C --> D["Tài khoản Vô hiệu hoá, ghi lịch sử: ai, lúc nào, lý do"]
    D --> E["Thu hồi mọi Phiên đăng nhập (BR-AUTH-06), huỷ Link kích hoạt hoặc link đặt lại còn hạn"]
    E --> F["Không gửi thư cho Khách hàng"]
    B -- "Vô hiệu hoá" --> G["Bấm Mở khoá"]
    G --> H{"Đã có mật khẩu hoặc liên kết Google?"}
    H -- "Có" --> I["Hoạt động"]
    H -- "Không" --> J["Chờ kích hoạt: Khách hàng tự gửi lại Link kích hoạt hoặc đăng nhập Google (US-502 AC3)"]
    B -- "Đã ẩn danh" --> K["Không có thao tác Khoá hay Mở khoá"]
```

Khoá chặn đăng nhập, nên người bị khoá không đặt đơn được bằng Tài khoản đó; đơn đã đặt trước khi khoá vẫn được xử lý (US-1302 AC4, BR-ORD-12).

Chi tiết Khách hàng ở back-office không hiện sổ địa chỉ và không cho sửa thông tin Khách hàng (US-1301 AC3).

### 4.2. Yêu cầu xoá dữ liệu (US-1101)

```mermaid
sequenceDiagram
    actor KH as Khách hàng
    actor QL as Quản lý shop
    participant HT as Hệ thống

    alt Khách hàng đăng nhập được
        KH->>HT: Gửi Yêu cầu xoá dữ liệu trong tài khoản
    else Tài khoản Chờ kích hoạt hoặc Vô hiệu hoá
        KH->>QL: Liên hệ kênh hỗ trợ
        QL->>HT: Ghi nhận Yêu cầu xoá dữ liệu (Chờ xác minh)
        QL->>QL: Xác minh người yêu cầu là chủ Tài khoản
        break Xác minh thất bại
            QL->>HT: Từ chối, nhập lý do (CMP-05.8)
        end
    end
    HT->>HT: Yêu cầu ở trạng thái Chờ
    loop Tới khi mọi Đơn hàng liên quan ở trạng thái cuối và không còn Hoàn tiền chờ
        HT->>HT: Giữ Chờ
    end
    QL->>HT: Bắt đầu xử lý (US-1101 AC2)
    HT->>HT: Đang xử lý: ẩn danh họ tên, số điện thoại, email, địa chỉ, email nhận hoá đơn (CMP-05)
    Note over HT: Giữ dữ liệu đơn cho kế toán, thuế: tên công ty, mã số thuế, địa chỉ công ty trên thông tin xuất hoá đơn
    HT->>HT: Tài khoản Đã ẩn danh, chỉ giữ hash email (BR-AUTH-09), thu hồi mọi Phiên (BR-AUTH-06)
    HT-->>QL: Hoàn tất, ghi thời điểm
```

### 4.3. Yêu cầu hỗ trợ ẩn danh Đơn hàng lịch sử chưa gắn Tài khoản (CMP-05.9)

```mermaid
sequenceDiagram
    actor KH as Người yêu cầu
    actor QL as Quản lý shop
    participant HT as Hệ thống

    KH->>QL: Gửi yêu cầu và mã từng Đơn hàng lịch sử
    QL->>HT: Tạo Yêu cầu hỗ trợ (user_id = null)
    loop Từng Đơn hàng được yêu cầu
        QL->>HT: PUT mã đơn, SĐT lúc đặt và giá trị một chi tiết không công khai
        HT->>HT: Tự đối chiếu trong bộ nhớ với dữ liệu Đơn hàng
        alt Cả ba kiểm tra đều khớp
            HT->>HT: Ghi hồ sơ đã xác minh, người và thời điểm
        else Có kiểm tra không khớp
            HT->>HT: Không thêm đơn vào phạm vi; chỉ ghi audit tổng quát
        end
    end
    alt Có ít nhất một Đơn hàng đã xác minh
        HT->>HT: Yêu cầu áp dụng riêng cho tập đơn đã xác minh
        loop Tới khi mọi đơn trong tập ở trạng thái cuối và không còn Hoàn tiền chờ
            HT->>HT: Giữ Chờ
        end
        QL->>HT: Bắt đầu xử lý
        HT->>HT: Ẩn danh dữ liệu cá nhân của các đơn đã xác minh; giữ dữ liệu kế toán
        HT-->>QL: Hoàn tất, ghi thời điểm
    else Không có Đơn hàng nào xác minh được
        QL->>HT: Từ chối, nhập lý do
        HT->>HT: Lưu lý do trên yêu cầu và ghi audit
    end
```

Không nhận cờ kết quả do client tự khai. Không lưu hoặc ghi giá trị thô của thông tin đối chiếu vào cơ sở dữ liệu, audit, log, trace hay thông báo lỗi; chỉ lưu kết quả kiểm tra, loại chi tiết, người xác minh và thời điểm. Đơn đã gắn Tài khoản của cùng người yêu cầu thuộc một yêu cầu riêng trong Tài khoản (CMP-05.7).

## 5. Truy vết

| Story   | Quy tắc                                | Sơ đồ          |
| ------- | -------------------------------------- | -------------- |
| US-504  | —                                      | 1, 3           |
| US-505  | BR-NTF-02, BR-AUTH-10                  | 1, 3           |
| US-506  | CMP-04                                 | 1, 3           |
| US-1101 | CMP-05, CMP-06, BR-AUTH-06, BR-AUTH-09 | 1, 2.2, 3, 4.2 |
| US-1102 | CMP-07                                 | 3, 4.1         |
| US-1301 | CMP-07                                 | 1, 3, 4.1      |
| US-1302 | BR-AUTH-01, 06; BR-ORD-12              | 1, 4.1         |
