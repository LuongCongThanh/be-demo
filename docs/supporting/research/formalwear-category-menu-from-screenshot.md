# Nghiên cứu menu Danh mục trong ảnh tham khảo

- **Ngày nghiên cứu:** 2026-12-12.
- **Câu hỏi:** Menu trong ảnh thuộc website nào, có những nhóm hàng gì, và có thể tham khảo điều gì cho Category của dự án?
- **Đầu vào:** ảnh người dùng cung cấp, tên file `Screenshot From 2026-12-12 11-28-34.png`.
- **Phạm vi:** đối chiếu ảnh với website bán hàng chính chủ; ghi nhận điều hướng và ví dụ phân nhóm công khai. Đây là tài liệu bổ trợ, chưa phải yêu cầu hay quyết định mở rộng sản phẩm.

## Kết quả đối chiếu

**Đã tìm được website khớp: ADAM STORE, `adamstorevn.com`.** Menu SẢN PHẨM trên trang chủ có đủ 16 nhãn theo đúng thứ tự trong ảnh, gồm hai cụm dễ nhận diện là SUITS LUXURY và MANGTO & SAFARI NAM. Độ tin cậy cao về việc website này có menu khớp ảnh; ảnh cắt không chứa tên miền nên không chứng minh được chính URL nơi người dùng chụp. [Nguồn: trang chủ ADAM STORE](https://adamstorevn.com/).

Ảnh cho thấy một danh sách điều hướng rộng hơn riêng Bộ vest: có sơ mi, quần, áo mặc thường ngày, đồ thể thao, áo ngoài, giày và phụ kiện. Có thể dùng nó làm ví dụ thực tế khi thảo luận Category; không thể suy ra schema hay cây Category bên trong hệ thống của nhà bán hàng từ menu.

## Toàn bộ 16 mục trong ảnh và URL đã kiểm tra

Cột nhãn chép theo ảnh, giữ nguyên thứ tự và cách viết. Cột URL được đối chiếu với liên kết trên trang chủ và mở trang đích chính thức trong ngày nghiên cứu; mỗi liên kết cũng là nguồn cho nhóm tương ứng.

| STT | Nhãn nhìn thấy trong ảnh | Trang nhóm hàng chính thức                                                              |
| --- | ------------------------ | --------------------------------------------------------------------------------------- |
| 1   | VEST NAM                 | [/collections/vest-nam](https://adamstorevn.com/collections/vest-nam)                   |
| 2   | SUITS LUXURY             | [/collections/suits-luxury](https://adamstorevn.com/collections/suits-luxury)           |
| 3   | ÁO SƠ MI NAM             | [/collections/so-mi-nam](https://adamstorevn.com/collections/so-mi-nam)                 |
| 4   | ÁO SƠ MI NGẮN TAY NAM    | [/collections/ao-so-mi-ngan-tay](https://adamstorevn.com/collections/ao-so-mi-ngan-tay) |
| 5   | QUẦN ÂU NAM              | [/collections/quan-au-nam](https://adamstorevn.com/collections/quan-au-nam)             |
| 6   | GIÀY DA NAM              | [/collections/giay-da-nam](https://adamstorevn.com/collections/giay-da-nam)             |
| 7   | ÁO POLO NAM              | [/collections/ao-polo-nam](https://adamstorevn.com/collections/ao-polo-nam)             |
| 8   | ÁO PHÔNG NAM             | [/collections/ao-phong-nam](https://adamstorevn.com/collections/ao-phong-nam)           |
| 9   | ĐỒ BỘ THỂ THAO           | [/collections/do-bo-the-thao](https://adamstorevn.com/collections/do-bo-the-thao)       |
| 10  | QUẦN BÒ NAM              | [/collections/quan-bo](https://adamstorevn.com/collections/quan-bo)                     |
| 11  | QUẦN NGỐ NAM             | [/collections/quan-ngo-nam](https://adamstorevn.com/collections/quan-ngo-nam)           |
| 12  | MANGTO & SAFARI NAM      | [/collections/mang-to-nam](https://adamstorevn.com/collections/mang-to-nam)             |
| 13  | ÁO KHOÁC NAM             | [/collections/ao-khoac-nam](https://adamstorevn.com/collections/ao-khoac-nam)           |
| 14  | ÁO LEN NAM               | [/collections/ao-len-nam](https://adamstorevn.com/collections/ao-len-nam)               |
| 15  | THẮT LƯNG NAM            | [/collections/that-lung-nam](https://adamstorevn.com/collections/that-lung-nam)         |
| 16  | QUẦN LÓT NAM             | [/collections/quan-lot-nam](https://adamstorevn.com/collections/quan-lot-nam)           |

**Lưu ý về URL:** lần đọc trực tiếp HTML trang chủ cho thấy SẢN PHẨM và VEST NAM cùng trỏ tới `/collections/vest-nam`; một kết quả đối chiếu khác trong phiên ghi nhận `/collections/all`. Trang `/collections/all` tồn tại với tiêu đề Tất cả sản phẩm. Vì vậy bảng ghi đường dẫn đã mở được cho nhóm vest, không khẳng định URL trong ảnh hoặc mọi phiên đều giống nhau. [Trang chủ](https://adamstorevn.com/); [Vest nam](https://adamstorevn.com/collections/vest-nam); [Tất cả sản phẩm](https://adamstorevn.com/collections/all).

## Những cách phân nhóm nhỏ hơn thực sự thấy trên website

Các ví dụ dưới đây giúp có chất liệu thảo luận sâu hơn tên nhóm lớn. Cần phân biệt **mục menu**, **nhóm được giới thiệu trong nội dung trang**, và **đặc điểm trong tên sản phẩm**; chúng không tự động là Category con.

| Nhóm           | Bằng chứng công khai                                                                                                                          | Có thể kết luận đến đâu                                                                                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vest           | Trang nhóm có các mẫu một và hai hàng khuy, trơn và kẻ.                                                                                       | Đây là đặc điểm của các mẫu; chưa có bằng chứng là nhánh menu. [Nguồn](https://adamstorevn.com/collections/vest-nam)                                                                                                                |
| Suits Luxury   | Danh sách gồm áo vest có ve nhọn, cổ sam và chất liệu nhung.                                                                                  | Luxury là nhãn nhóm bán hàng đã thấy; chưa xác minh tiêu chuẩn phân hạng hay quan hệ dữ liệu với Vest nam. [Nguồn](https://adamstorevn.com/collections/suits-luxury)                                                                |
| Sơ mi          | Sơ mi ngắn tay có URL riêng, ngang hàng với Sơ mi nam trên menu. Nội dung trang ngắn tay giới thiệu kiểu trơn, sọc dọc, caro và họa tiết hoa. | Chiều dài tay được dùng ở mức điều hướng; các kiểu họa tiết được nêu trong bài giới thiệu, chưa xác minh là Category con. [Menu](https://adamstorevn.com/); [Sơ mi ngắn tay](https://adamstorevn.com/collections/ao-so-mi-ngan-tay) |
| Polo           | Nội dung trang giới thiệu kiểu trơn, kẻ ngang, sọc dọc và cổ kiểu.                                                                            | Đây là cách giới thiệu dòng mẫu, chưa chứng minh cây Category. [Nguồn](https://adamstorevn.com/collections/ao-polo-nam)                                                                                                             |
| Áo phông       | Tiêu đề trang đích là ÁO PHÔNG MONGTOGHI NAM; nội dung nhắc cổ polo, cổ tròn, cổ mở và cổ tim.                                                | Nhãn menu có thể ngắn hơn tên trang; không nên xem chúng là hai Category chỉ vì tên khác nhau. [Nguồn](https://adamstorevn.com/collections/ao-phong-nam)                                                                            |
| Quần ngố       | Nội dung giới thiệu chất liệu kaki/cotton và kiểu cạp chun/cạp thường.                                                                        | Có nhiều trục phân loại, không có bằng chứng chúng là các nhánh loại trừ nhau. [Nguồn](https://adamstorevn.com/collections/quan-ngo-nam)                                                                                            |
| Giày da        | Nội dung trang giới thiệu Oxford, Loafer, Monkstrap, Slipper và dép da; Loafer còn nhắc Penny, Horsebit, Tassel.                              | Có ví dụ nhóm kiểu giày nhỏ hơn, nhưng đây là nội dung giới thiệu; không khẳng định có đủ URL Category con hoặc mẫu còn bán. [Nguồn](https://adamstorevn.com/collections/giay-da-nam)                                               |
| Đồ bộ thể thao | Danh sách có các sản phẩm áo phông thể thao và quần đùi thể thao riêng.                                                                       | Tên nhóm Đồ bộ không đủ để suy ra mỗi Product luôn bán thành bộ. [Nguồn](https://adamstorevn.com/collections/do-bo-the-thao)                                                                                                        |
| Quần lót       | Danh sách có mẫu quần sịp đùi và mẫu tam giác.                                                                                                | Có ví dụ về kiểu sản phẩm; chưa xác minh thành hai Category con. [Nguồn](https://adamstorevn.com/collections/quan-lot-nam)                                                                                                          |

Trang Vest và Suits Luxury còn hiển thị lọc theo khoảng giá và điều khiển sắp xếp. Đây là chức năng lọc danh sách, không phải bằng chứng cho một cấp Category nữa. [Vest nam](https://adamstorevn.com/collections/vest-nam); [Suits Luxury](https://adamstorevn.com/collections/suits-luxury).

## Liên hệ với dự án

Theo [GLOSSARY.md](../../../GLOSSARY.md), Category là nhóm phân loại Product, xếp thành cây; GarmentType hiện mô tả năm loại món của sản phẩm vest: Áo vest, Quần âu, Gile, Sơ mi, Bộ vest. Hai khái niệm này phục vụ hai mục đích khác nhau.

Ảnh cho ví dụ cụ thể rằng **nội dung Category có thể phong phú hơn năm giá trị GarmentType**. Chẳng hạn Polo, Áo len, Quần bò, Giày da và Thắt lưng đều xuất hiện trong ảnh, nhưng không nằm trong năm tên GarmentType đang ghi ở tài liệu dự án. Đây là đối chiếu giữa nguồn tham khảo và tài liệu hiện tại, không phải quyết định nhận thêm các nhóm hàng đó.

Để dễ đọc, có thể gom 16 mục của ảnh thành các cụm **phân tích** sau; đây không phải cây mà ADAM STORE công bố và cũng chưa phải cây Category của dự án:

- Vest: Vest nam, Suits Luxury.
- Sơ mi: Sơ mi nam, Sơ mi ngắn tay nam.
- Áo mặc thường ngày: Polo, Phông, Len.
- Áo ngoài: Mangto & Safari, Áo khoác.
- Quần: Quần âu, Quần bò, Quần ngố.
- Thể thao: Đồ bộ thể thao.
- Giày và phụ kiện: Giày da, Thắt lưng.
- Đồ lót: Quần lót.

Những cụm này chỉ tổ chức lại nhãn đã chép từ ảnh, nhằm giúp người đọc cân nhắc độ rộng của cửa hàng. Chưa thêm scope, seed, enum, quy tắc mặc định hay quyết định schema nào từ nghiên cứu này.

## Bằng chứng và giới hạn

| Mức chắc chắn             | Điều đã kiểm tra hoặc chưa biết                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Cao                       | Đã đọc ảnh và đối chiếu đủ 16 nhãn, đúng thứ tự với menu trang chủ chính thức.                                                            |
| Cao trong ngày nghiên cứu | Đã mở các trang đích trong bảng; quan sát nội dung nhóm và ví dụ ở các trang được dẫn trực tiếp. Nội dung bán hàng có thể thay đổi.       |
| Chưa xác minh             | Tên miền/URL gốc của chính ảnh cắt, nguyên nhân chênh lệch liên kết Vest giữa các kết quả đọc.                                            |
| Chưa xác minh             | Cây Category trong database, nhánh nào là LeafCategory, quy tắc gán Product, nhóm động hay tĩnh, quan hệ nhiều nhóm và tiêu chuẩn Luxury. |
| Chưa quyết định           | Dự án giữ phạm vi vest hiện tại hay nhận thêm các nhóm hàng trong ảnh; độ sâu và tên Category cụ thể.                                     |

## Nguồn chính đã rà soát

Tra cứu bằng các cụm nhận diện trong ảnh, sau đó đọc nguồn chính chủ; không dùng bài tổng hợp để quyết định tên nhóm. Lần mở Google trực tiếp gặp trang giới hạn truy cập `/sorry/` và HTTP 429, nên không xác minh được giao diện kết quả Google; nghiên cứu tiếp tục bằng công cụ tìm kiếm web và các trang chính thức. Không thử vượt giới hạn truy cập.

Nguồn là [trang chủ ADAM STORE](https://adamstorevn.com/), [trang tất cả sản phẩm](https://adamstorevn.com/collections/all), cùng 16 trang nhóm và các mục nội dung được dẫn trực tiếp phía trên. Ngày truy cập: **2026-12-12**.
