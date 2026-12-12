# Báo cáo module Category — 2026-12-12

> **Tài liệu bổ trợ:** ảnh chụp hiện trạng, không thay quy tắc nghiệp vụ hoặc API Contract.
> Phạm vi: Category trong Backend `be-demo`, nhánh `dev`, HEAD `895e83a6`. Source Category không có thay đổi cục bộ trong lần khảo sát; workspace đang có các thay đổi tài liệu và `package-lock.json` từ trước.

## 1. Kết luận

**Backend Category đã triển khai các chức năng chính:** cây danh mục, tạo/sửa/chuyển cha/ẩn/xoá có phân quyền, slug ổn định, bản dịch theo ngôn ngữ và ảnh thumbnail/banner. Phần đa ngôn ngữ đã có code thực tế; không còn chỉ là thiết kế hoặc chỉ hỗ trợ Việt/Anh.

**Chưa hoàn tất toàn bộ yêu cầu MVP:** các thao tác ghi Category, bản dịch, ảnh và ngôn ngữ chưa ghi lịch sử audit ai làm, lúc nào, giá trị trước/sau. Việc này đã nằm trong [Ticket 89](../../plan/tasks/todo/89-back-office-audit-logs.md).

Kiểm chứng mới trong phiên này: `npm test -- --dir src/modules/catalog/category` đạt **12 file, 81 test**. Chưa chạy lại E2E trên PostgreSQL, chưa gọi Google/Cloudinary thật, chưa kiểm tra CMS/storefront hoặc trạng thái deploy. Vì vậy, báo cáo xác nhận mức triển khai Backend và kết quả test nêu trên, không xác nhận đã vận hành production.

## 2. Category dùng để làm gì?

Category là **nhóm phân loại Sản phẩm theo cây nhiều cấp**. Ví dụ `Trang phục > Áo vest`; mỗi Sản phẩm thuộc đúng một Danh mục. Danh mục có thể tồn tại trước khi có Sản phẩm.

Giới tính, Loại trang phục, Phom, size, màu, Vải, giá và tồn kho không phải các trường của Category. Các thuộc tính đó thuộc Product, Biến thể hoặc danh sách tham chiếu tương ứng. Quy tắc mới yêu cầu 3 ảnh là của **Product**, không áp vào hai ô ảnh tuỳ chọn của Category.

Nguồn: [GLOSSARY](../../../../GLOSSARY.md), [schema Category/Product](../../../../prisma/schema/schema.prisma), [BR-CAT-14/17/18](../../../canonical/business/04-business-rules.md).

## 3. Module hoạt động như thế nào?

### 3.1. Tạo Danh mục

1. Admin đăng nhập back-office và mở chức năng tạo Danh mục. Quản lý shop đọc được dữ liệu quản trị nhưng không tạo/sửa/xoá được.
2. Admin nhập tên gốc tiếng Việt, chọn Danh mục cha hoặc để gốc; có thể nhập mô tả, thứ tự và cờ hiển thị.
3. Backend kiểm dữ liệu, kiểm cha tồn tại và sinh slug từ tên Việt. Slug trùng trả `409`, không tự thêm hậu tố; không sinh được slug hợp lệ thì trả lỗi.
4. Lưu Category cùng các bản ghi bản dịch cần xử lý. Trả kết quả ngay, không chờ Google dịch hoặc upload ảnh.
5. Nếu cấu hình dịch đã bật, worker xử lý tên ở nền. Chưa có bản dịch thì storefront dùng tên Việt.
6. Admin có thể tải và gắn thumbnail/banner sau. Không có ảnh vẫn tạo và đọc Danh mục được.

[Xem sơ đồ hoạt động Category](../../../canonical/business/assets/module-activity/category-create.svg).

### 3.2. Các trường của request tạo hiện tại

| Trường        | Bắt buộc | Hành vi hiện tại                                                                   |
| ------------- | -------- | ---------------------------------------------------------------------------------- |
| `name`        | Có       | Tên gốc tiếng Việt, trim, không rỗng, tối đa 150 ký tự                             |
| `parentId`    | Không    | UUID cha đã tồn tại; bỏ qua hoặc `null` để tạo gốc                                 |
| `description` | Không    | Mô tả Danh mục                                                                     |
| `sortOrder`   | Không    | Số nguyên không âm, mặc định 0                                                     |
| `isVisible`   | Không    | Mặc định `true`; hiệu lực hiển thị còn phụ thuộc các tổ tiên                       |
| `nameEn`      | Không    | Trường tương thích cho bản dịch Anh: chuỗi là sửa tay, `null` yêu cầu dịch tự động |

Client không tự gửi `slug`; trường không được cho phép sẽ bị validation từ chối. ID, slug, timestamps và metadata xử lý bản dịch do hệ thống quản lý. Các ngôn ngữ khác được biên tập qua API bản dịch theo locale, không cần nhập một loạt trường tên khi tạo.

Nguồn: [CreateCategoryDto](../../../../src/modules/catalog/category/admin/dto/category/create-category.dto.ts), [UpdateCategoryDto](../../../../src/modules/catalog/category/admin/dto/category/update-category.dto.ts), [AdminCategoryService](../../../../src/modules/catalog/category/application/admin-category.service.ts).

### 3.3. Sửa, sắp xếp, chuyển cha, ẩn và xoá

- **Đổi tên:** đổi tên Việt và xử lý lại bản dịch liên quan, nhưng giữ slug. Tên hiển thị không phải khoá duy nhất sau khi đổi tên; UUID/slug là định danh.
- **Sắp xếp:** sửa `sortOrder` từng Danh mục. Các node cùng cha ở storefront sắp theo thứ tự, rồi tên Việt, rồi ID để ổn định kết quả.
- **Chuyển cha:** gán cha khác hoặc `null` về gốc. Chặn tự làm cha, chuyển vào hậu duệ và cha không tồn tại. Có transaction và advisory lock để các lượt chuyển đối nghịch không tạo vòng khi chạy đồng thời.
- **Ẩn:** node chỉ hiện nếu nó và mọi tổ tiên đều hiện. Không ghi đè cờ hiển thị của tất cả con; bật lại cha thì con vốn hiện xuất hiện lại, con vốn tự ẩn vẫn ẩn.
- **Xoá:** chỉ xoá lá rỗng. Còn con hoặc Sản phẩm bất kỳ trạng thái nào, kể cả đã ngừng bán, trả `409`. Phải chuyển con/gán lại Sản phẩm trước; FK `RESTRICT` bảo vệ dữ liệu cả khi có request đồng thời.

Ẩn Danh mục không tự ngừng bán Sản phẩm. Lọc Product theo `categoryId` lấy Danh mục đó và các hậu duệ đang hiển thị; đọc/lọc trực tiếp nhánh ẩn trả `404`. Sản phẩm vẫn có thể xuất hiện trong tìm kiếm hoặc danh sách chung không lọc Danh mục nếu nó đáp ứng quy tắc Product.

Nguồn: [service quản trị](../../../../src/modules/catalog/category/application/admin-category.service.ts), [cây hiển thị](../../../../src/modules/catalog/category/domain/tree/category-tree.ts), [ProductService](../../../../src/modules/catalog/product/application/product.service.ts), [truy vấn lọc Product](../../../../src/modules/catalog/product/infrastructure/product-search.query.ts), [ADR 0001](../../../canonical/adr/0001-category-delete-restrict.md).

### 3.4. Ngôn ngữ và dịch tên

Đã có ba bảng: `categories`, `category_translations`, `category_languages`. Bản dịch giữ cùng ID/slug Category, duy nhất theo Category và locale. `nameEn` là lớp tương thích từ bản ghi `en`, không phải hệ thống dịch riêng.

- Allowlist hiện tại: **vi, en, th, ja, ko, zh-CN, fr, de, es**. Migration cấu hình sẵn chín locale; mặc định bật `vi/en`. Đây là mặc định trong mã/migration, không phải kết quả đọc cấu hình DB đang chạy.
- Admin bật/tắt các locale đã cấu hình; không tắt được `vi`, không thêm locale tuỳ ý qua API hiện tại.
- Đọc công khai mặc định `vi`; locale không hỗ trợ hoặc đã tắt bị từ chối. Khi chưa có tên của locale đích, dùng tên Việt.
- Có API đọc danh sách bản dịch, sửa tay từng locale và yêu cầu dịch lại. Sửa một locale không sửa các locale khác.
- Đổi tên gốc giữ bản đã sửa tay và đánh dấu cần rà soát. Bản dịch máy cũ được đưa về chờ dịch lại.
- Retry chủ động giữ tên cũ cho tới khi dịch thành công. Tên còn lưu vẫn có thể được hiển thị khi đang chờ, lỗi hoặc cần rà soát; fallback phụ thuộc việc có tên hay không.

Worker chạy trong tiến trình Backend khi có `GOOGLE_TRANSLATE_API_KEY`: xử lý ngay lúc khởi động rồi poll mỗi 5 giây, tối đa 10 bản dịch mỗi lượt, lease 60 giây, timeout gọi Google 10 giây. Thiếu key thì công việc vẫn chờ trong DB; dịch lỗi chuyển `FAILED` và chờ Admin retry. Có kiểm source version, revision, generation và lease để kết quả cũ không ghi đè sau sửa tay, đổi tên, retry, tắt locale hoặc xoá Category.

Hai chi tiết vận hành hiện tại: bật locale enqueue các Category trong một transaction, không phải chia batch 10; batch 10 chỉ là phần worker. Bật lại locale giữ bản sửa tay nhưng đưa các bản máy về chờ, kể cả bản đã dịch trước đó.

Nguồn: [allowlist](../../../../src/modules/catalog/category/domain/localization/category-locale.ts), [dịch/ngôn ngữ](../../../../src/modules/catalog/category/application/category-language.service.ts), [biên tập bản dịch](../../../../src/modules/catalog/category/application/admin-category-translation.service.ts), [worker](../../../../src/modules/catalog/category/application/category-translation.service.ts), [adapter Google](../../../../src/modules/catalog/category/infrastructure/category-translation.client.ts).

### 3.5. Ảnh Danh mục

Mỗi Category có hai ô độc lập, đều tuỳ chọn: `thumbnail` và `banner`.

Luồng: tạo Category → xin chữ ký upload cho ID và ô ảnh → client upload thẳng Cloudinary → gửi `storageKey` để gắn ảnh. Backend kiểm key đúng Category/ô ảnh và kiểm file thật: JPEG, PNG hoặc WebP, lớn hơn 0 và tối đa 5 MiB. Gửi `storageKey: null` để gỡ một ô ảnh.

Thay/gỡ ảnh hoặc xoá Category không xoá ngay object Cloudinary cũ, nhằm tránh tình huống request khác gắn lại object đó. Chưa có quy trình dọn object mồ côi trong phạm vi module này. Ảnh Category vẫn là tuỳ chọn; không áp quy tắc giữ bộ ảnh vest hoặc tối thiểu 3 ảnh của Product sang Category.

Nguồn: [controller ảnh](../../../../src/modules/catalog/category/admin/controllers/admin-category-image.controller.ts), [service ảnh](../../../../src/modules/catalog/category/application/admin-category-image.service.ts), [ràng buộc ảnh](../../../../src/modules/catalog/category/domain/image/category-image.constants.ts), [Cloudinary adapter](../../../../src/infrastructure/storage/cloudinary.client.ts).

## 4. Đã làm tới đâu?

| Nhóm chức năng                                                          | Trạng thái theo source hiện tại     |
| ----------------------------------------------------------------------- | ----------------------------------- |
| Tạo gốc/con, sửa và phân trang quản trị                                 | Đã có                               |
| Chuyển cha, chống vòng kể cả trường hợp đồng thời                       | Đã có                               |
| Slug tự sinh và giữ ổn định sau khi tạo                                 | Đã có                               |
| Sắp xếp, ẩn cả nhánh, đọc công khai                                     | Đã có                               |
| Xoá có kiểm tra phụ thuộc và FK `RESTRICT`                              | Đã có                               |
| Phân quyền xem/ghi cho back-office                                      | Đã có                               |
| Lọc Product theo Danh mục và hậu duệ                                    | Đã có                               |
| Locale bật/tắt, dịch nền, fallback Việt                                 | Đã có                               |
| Sửa/retry từng locale, bảo vệ bản sửa tay và kết quả cũ                 | Đã có                               |
| Upload/gắn/gỡ thumbnail và banner                                       | Đã có                               |
| Audit thao tác ghi Category/bản dịch/ảnh/ngôn ngữ                       | **Chưa có — Ticket 89**             |
| Nghiệm thu PostgreSQL, Google, Cloudinary, CMS/store và môi trường đích | **Chưa xác minh trong báo cáo này** |

Tracker ghi [Ticket 05](../../plan/tasks/done/05-nested-categories.md), [24](../../plan/tasks/done/24-category-content.md) và [43](../../plan/tasks/done/43-migrate-catalog-category.md) là `done`. Source hiện tại xác nhận các chức năng chính tương ứng đã tồn tại. Trạng thái ticket không tự chứng minh đã deploy hoặc toàn bộ tích hợp bên ngoài đã nghiệm thu.

Trong checkout hiện tại, thư mục Category có 48 file TypeScript nguồn và 12 file `.spec.ts`. Cấu trúc tách `admin`, `storefront`, service ứng dụng, domain và adapter infrastructure. Category là một feature trong module Catalog, không sở hữu dữ liệu giá hoặc tồn kho.

## 5. API hiện có

Có **16 operation liên quan Category và ngôn ngữ** trong `docs/openapi/openapi.json`. Mọi đường dẫn có prefix `/api/v1`.

| Method và path sau prefix                               | Quyền               | Công dụng                                     |
| ------------------------------------------------------- | ------------------- | --------------------------------------------- |
| `GET /categories`                                       | Công khai           | Cây hiển thị theo locale                      |
| `GET /categories/:id`                                   | Công khai           | Chi tiết node UUID hiển thị hiệu lực          |
| `GET /languages`                                        | Công khai           | Các ngôn ngữ đang bật                         |
| `GET /admin/categories`                                 | Quản lý shop, Admin | Danh sách phẳng có phân trang, gồm cả node ẩn |
| `GET /admin/categories/:id`                             | Quản lý shop, Admin | Chi tiết quản trị                             |
| `POST /admin/categories`                                | Admin               | Tạo Danh mục                                  |
| `PATCH /admin/categories/:id`                           | Admin               | Sửa nội dung, cha, thứ tự, hiển thị           |
| `DELETE /admin/categories/:id`                          | Admin               | Xoá lá rỗng                                   |
| `GET /admin/categories/:id/translations`                | Quản lý shop, Admin | Xem bản dịch theo locale                      |
| `PATCH /admin/categories/:id/translations/:locale`      | Admin               | Sửa bản dịch riêng                            |
| `POST /admin/categories/:id/translations/:locale/retry` | Admin               | Retry một locale                              |
| `POST /admin/categories/:id/translation/retry`          | Admin               | Route tương thích retry tiếng Anh             |
| `POST /admin/categories/:id/images/:slot/presign`       | Admin               | Xin chữ ký upload thumbnail/banner            |
| `PATCH /admin/categories/:id/images/:slot`              | Admin               | Gắn/gỡ ảnh đã upload                          |
| `GET /admin/languages`                                  | Quản lý shop, Admin | Xem các locale cấu hình                       |
| `PATCH /admin/languages/:locale`                        | Admin               | Bật/tắt locale đã cấu hình                    |

Nguồn: [OpenAPI hiện tại](../../../openapi/openapi.json), [controller quản trị](../../../../src/modules/catalog/category/admin/controllers/admin-category.controller.ts), [controller công khai](../../../../src/modules/catalog/category/storefront/controllers/category.controller.ts), [quyền cố định](../../../../src/security/contracts/role-permissions.ts).

Không có API đọc Category theo slug; route chi tiết hiện nhận UUID. Admin list chỉ có phân trang, không có tìm kiếm/lọc nâng cao trong contract hiện tại. Không coi các API chưa có này là thiếu yêu cầu MVP nếu chưa có nghiệp vụ tương ứng được duyệt.

## 6. Còn thiếu những gì?

### 6.1. Yêu cầu đã chốt nhưng chưa làm: audit

[Nghiệp vụ phân quyền §4](../../../canonical/business/02-actors-permissions.md#4-quy-tắc-kiểm-soát) yêu cầu mọi thao tác ghi back-office lưu người thực hiện, thời điểm và giá trị trước/sau. Các service ghi Category chưa gọi `AuditLog.record`; không có interceptor audit toàn app tự bổ sung phần này. Ví dụ constructor của `AdminCategoryService` chỉ có repository, languages và transaction runner; service ảnh/bản dịch/ngôn ngữ cũng chưa có audit.

[Ticket 89](../../plan/tasks/todo/89-back-office-audit-logs.md) đã liệt kê các route còn thiếu: tạo/sửa/xoá Category, sửa/retry bản dịch, gắn/gỡ ảnh và bật/tắt locale. Đây là phần thiếu triển khai thực sự, không phải chỉ thiếu tài liệu. Route presign không ghi DB nên ticket không yêu cầu audit cho thao tác này.

### 6.2. Còn phải kiểm chứng để xác nhận vận hành

- Chạy lại các E2E HTTP/DB của Category trên PostgreSQL test riêng; nghiệm thu các ca move đồng thời, FK, dịch stale và migration.
- Kiểm Google thật: credential, quota, kết quả dịch, retry và phục hồi worker trên môi trường đích.
- Kiểm upload/gắn ảnh Cloudinary thật, cấu hình và URL trả về.
- Kiểm luồng CMS → Backend → storefront, gồm đổi ngôn ngữ và cache theo locale. Repo này không đủ bằng chứng để kết luận các ứng dụng bên ngoài chưa làm; trạng thái tích hợp chưa được khảo sát trong phiên này.
- Gắn bằng chứng kiểm thử vào các dòng traceability Category theo quy ước repo. Các dòng liên quan đang `Not assessed`; kết quả unit hiện tại không thay thế bằng chứng E2E hoặc tự chuyển cả nhóm thành `PASS`.

### 6.3. Tài liệu cần đồng bộ, không phải lập trình lại

- US-801 hiện chỉ có một AC chung; cần gom các quy tắc tạo/cha/slug/ẩn/dịch/ảnh đã có thành tiêu chí nghiệm thu rõ hơn.
- Ticket 24 còn đoạn lịch sử ghi đa ngôn ngữ chưa triển khai hoặc còn chờ ticket con; source hiện tại và phần kết quả sau đó đã xác nhận triển khai. Không dùng đoạn giữa file làm hiện trạng mới nhất.
- Bảng API cũ trong `architecture/modules/catalog.md` viết query `category`; contract/code hiện dùng `categoryId`. Báo cáo này dùng code và OpenAPI làm căn cứ cho API hiện tại.
- Chính sách chọn Danh mục cho Product chưa được quy định rõ trong business: source cho chọn mọi Danh mục tồn tại, không bắt là lá hoặc đang hiện. Đây là điểm cần chốt nếu muốn giới hạn lựa chọn trên form Product; chưa phải lỗi Category được xác nhận.

### 6.4. Giới hạn hiện tại đã có chủ đích

Không có kéo/thả sắp xếp hàng loạt, cascade delete, giới hạn cứng độ sâu, API breadcrumb riêng, CRUD thêm locale tuỳ ý, crop/tỷ lệ ảnh bắt buộc hoặc dọn Cloudinary object mồ côi. Đây không mặc định là các hạng mục MVP còn nợ. Dịch Product cũng không thuộc Category.

## 7. Kiểm chứng trong phiên báo cáo

| Kiểm tra                                                          | Kết quả và giới hạn                                                                                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Đọc source, DTO, controller, schema, OpenAPI, ticket và nghiệp vụ | Đã đối chiếu để phân biệt hành vi hiện tại với thiết kế hoặc lịch sử                                                        |
| `npm test -- --dir src/modules/catalog/category`                  | **PASS: 12 file, 81 test**, exit 0                                                                                          |
| Lượt đầu `npm test -- src/modules/catalog/category`               | Trả 36 file/243 test vì chọn cả các bản Category trong worktree có sẵn; không dùng số này làm số liệu của checkout hiện tại |
| E2E PostgreSQL                                                    | Chưa chạy trong phiên này; không ghi dữ liệu DB chỉ để lập báo cáo                                                          |
| Google/Cloudinary thật, CMS/storefront, deploy và CI hiện tại     | Chưa kiểm chứng                                                                                                             |

Bộ test hiện có bao gồm DTO, cây hiển thị, CRUD/content/removal, ảnh, biên tập, worker, adapter Google và race ngôn ngữ. Có sẵn E2E quản trị, storefront, luồng chung và migration locale; sự tồn tại của các file này không đồng nghĩa chúng đã chạy đạt trong phiên này:

- [Admin Category E2E](../../../../test/admin/catalog/categories.e2e-spec.ts): cấu trúc cây, quyền, locale, biên tập, stale result, xoá và FK.
- [Storefront Category E2E](../../../../test/storefront/catalog/categories.e2e-spec.ts): cây và nhánh ẩn.
- [Cross-audience Category E2E](../../../../test/shared/catalog/categories.e2e-spec.ts): validation, slug, fallback, ảnh, race move và conditional writes.
- [Migration locale E2E](../../../../test/system/catalog/category-locale-migration.e2e-spec.ts): giữ định danh, trạng thái biên tập và ảnh khi chuyển dữ liệu.
- [Storefront Product E2E](../../../../test/storefront/catalog/products.e2e-spec.ts): tích hợp lọc theo Danh mục và hậu duệ.

Lần này chỉ bổ sung báo cáo; không sửa code, schema, migration, các ticket đã có hoặc dữ liệu thật. Không kết luận kiểm thử toàn bộ ứng dụng đã đạt từ bộ test Category.

## Cập nhật 2026-12-12 — Phân tích Category cho vest và âu phục

**Trạng thái: đề xuất đang phỏng vấn, chưa phải cây Danh mục hoặc quy tắc gán Sản phẩm được duyệt.** Phần hiện trạng ở trên giữ nguyên; chưa sửa code, seed hay quy tắc canonical theo đề xuất dưới đây.

### A. Những ranh giới đã được chốt

- Category là cây phân loại để duyệt hàng; một Sản phẩm thuộc một Category. Cây do Admin quản lý, không phải enum Loại trang phục cố định.
- Giới tính và Phương thức bán là thuộc tính Sản phẩm. Cùng một mẫu có thể bán sẵn và nhận May đo mà vẫn chỉ thuộc một Category.
- Loại trang phục quyết định các quy tắc riêng như Phom, Bảng số đo, tuỳ chọn May đo và liên kết Bộ vest. Category không thay thế thuộc tính này, dù nhãn cùng là “Áo vest” hoặc “Bộ vest”.
- Size/màu/SKU/giá/tồn kho thuộc Biến thể; Vải và Kiểu ve/Kiểu cổ có danh sách riêng. Không biến các tổ hợp đó thành nhánh Category.
- Chưa có taxonomy âu phục cụ thể được duyệt trong tài liệu hiện tại. Năm Loại trang phục đã chốt không có nghĩa hệ thống đã có năm Category tương ứng.

Nguồn: [GLOSSARY](../../../../GLOSSARY.md), [BR-CAT-14/20/22/25/26](../../../canonical/business/04-business-rules.md), [map Product offerings](../../plan/initiatives/product-offerings/map.md), [Ticket 24](../../plan/tasks/done/24-category-content.md).

### B. Cây khởi điểm đề xuất

```text
Âu phục
├── Bộ vest
├── Áo vest
├── Quần âu
├── Gile
└── Sơ mi
```

Đây là cây khởi điểm để thảo luận, không hard-code trong Backend. Admin vẫn dùng chức năng thêm/sửa/chuyển cha đang có. Các nhánh Phụ kiện, blazer, tuxedo hoặc nhóm hàng khác cần xác nhận phạm vi bán trước khi bổ sung; chưa tự tạo dữ liệu cho chúng.

Không nhân bản cây theo Nam/Nữ hoặc Hàng có sẵn/May đo. Những mục điều hướng đó có thể biểu diễn tập Sản phẩm theo thuộc tính; việc triển khai filter mới phải theo API/ticket tương ứng, không mặc định đã có.

### C. Category cần những trường nào?

| Thông tin        | Vai trò với cửa hàng âu phục                                              |
| ---------------- | ------------------------------------------------------------------------- |
| Tên Việt         | Nhãn nhóm hàng rõ ràng như Bộ vest, Quần âu                               |
| Tên dịch         | Hiển thị cùng Danh mục trong các ngôn ngữ bật, qua luồng bản dịch hiện có |
| Slug             | Hệ thống sinh và giữ ổn định khi Admin đổi tên/cha                        |
| Mô tả            | Giới thiệu nhóm hàng; không thay mô tả hay thông số từng Sản phẩm         |
| Danh mục cha     | Tổ chức cây và cho phép duyệt cả nhóm con/cháu                            |
| Thứ tự           | Điều khiển thứ tự các nhóm hàng                                           |
| Hiển thị         | Điều khiển nhánh trên storefront                                          |
| Thumbnail/banner | Ảnh đại diện và ảnh đầu nhóm; độc lập, đều tuỳ chọn                       |

Các trường Category hiện có đủ để biểu diễn cây đề xuất; chưa có căn cứ phải thêm Phom, Giới tính, Vải, Giá từ hay danh sách size vào Category. Ràng buộc tối thiểu 3 ảnh của Product không áp vào Category.

Ví dụ một mẫu “Classic” có Category Bộ vest, Giới tính Nam, Loại trang phục Bộ vest và bật cả Hàng có sẵn/May đo. Tên Category có thể được biên tập mà Loại trang phục và hai Phương thức bán của mẫu không tự đổi.

### D. Những điểm cần chốt trong vòng này

1. **Cây khởi điểm:** dùng nhánh Âu phục với năm nhóm Bộ vest, Áo vest, Quần âu, Gile, Sơ mi trước; các nhóm hàng khác xác nhận riêng. Đề xuất đồng ý.
2. **Gán Sản phẩm:** chỉ gán trực tiếp vào Category lá; Category cha tổng hợp Sản phẩm từ con/cháu. Đề xuất đồng ý, nhưng đây là thay đổi so với code hiện tại chỉ kiểm Category tồn tại. Cách xử lý khi Category lá đã có Sản phẩm được thêm con là quyết định phụ thuộc, chỉ làm rõ nếu chọn phương án này.
3. **Phân loại theo dịp:** giai đoạn này chưa tạo Category chính riêng như Vest cưới/Công sở; giữ phân loại chính theo món. Cách duyệt theo dịp, nếu cần, sẽ được đặc tả riêng để không buộc một Sản phẩm chọn giữa hai nhu cầu sử dụng. Đề xuất đồng ý.

Các câu hỏi trên không mở lại quy tắc slug, dịch, ảnh tuỳ chọn, ẩn nhánh và xoá RESTRICT đã có. Chưa thêm ràng buộc tự suy Loại trang phục từ tên Category hoặc giới hạn theo nhánh ẩn.

## Cập nhật 2026-12-12 — Bộ Category mặc định khởi điểm

Chủ dự án đã đồng ý ba hướng ở phần phân tích trước: cây theo loại món, gán trực tiếp vào Danh mục lá và chưa tách Category chính theo dịp. Phần đề xuất trước được giữ lại để tra lịch sử; quyết định mới nhất được ghi tại đây và [map Product offerings](../../plan/initiatives/product-offerings/map.md).

Bộ khởi điểm gồm **6 Category: một cha và năm lá**. Tên/quan hệ theo cây đã đồng ý; slug là kết quả dự kiến từ quy tắc sinh slug hiện tại, thứ tự dưới đây là đề xuất cấu hình ban đầu.

| Tên     | Cha     | Slug dự kiến | Thứ tự đề xuất | Dùng cho                                             |
| ------- | ------- | ------------ | -------------- | ---------------------------------------------------- |
| Âu phục | Gốc     | `au-phuc`    | 0              | Nhóm cha tổng hợp, không gán Sản phẩm trực tiếp      |
| Bộ vest | Âu phục | `bo-vest`    | 10             | Bộ gồm Áo vest và Quần âu, có thể thêm Gile          |
| Áo vest | Âu phục | `ao-vest`    | 20             | Mẫu Áo vest bán riêng hoặc liên kết trong Bộ vest    |
| Quần âu | Âu phục | `quan-au`    | 30             | Mẫu Quần âu bán riêng hoặc liên kết trong Bộ vest    |
| Gile    | Âu phục | `gile`       | 40             | Gile bán riêng hoặc là món thêm của Bộ vest          |
| Sơ mi   | Âu phục | `so-mi`      | 50             | Sơ mi bán riêng; không phải món liên kết của Bộ vest |

Chưa đưa các nhánh Nam/Nữ, Hàng có sẵn/May đo, màu, size hoặc Phom vào cây mặc định; chúng đã có ý nghĩa riêng trên Sản phẩm/Biến thể. Category không tự suy hoặc ép Loại trang phục từ tên.

Nếu sau này cửa hàng bán phụ kiện, có thể thảo luận một nhánh riêng Phụ kiện với Cà vạt, Nơ và Khăn cài túi. Đây là mở rộng có điều kiện, chưa thuộc bộ sáu Category đã chọn và chưa tạo dữ liệu cho các nhóm đó.

Thumbnail/banner có thể bổ sung sau; không bắt 3 ảnh cho Category. Chưa chạy seed hay ghi DB. Khi lập kế hoạch khởi tạo phải đối chiếu slug/danh mục đang có để tái sử dụng hoặc xử lý xung đột, không tự xoá hay thay cây hiện hữu.

Quy tắc gán vào Danh mục lá đã được đồng ý nhưng chưa triển khai; trường hợp thêm/chuyển con vào một Danh mục lá đang có Sản phẩm còn cần làm rõ trước khi viết spec triển khai. Yêu cầu hiện tại là danh sách mặc định, không phải cho phép bắt đầu code hoặc seed.

## Cập nhật 2026-12-12 — Mở rộng Category con theo kiểu dáng

**Trạng thái: đề xuất để chủ dự án duyệt.** Chủ dự án yêu cầu danh mục chi tiết hơn, có các kiểu vest và chia riêng Áo/Quần. Bộ sáu Category ở phần trước chỉ là nhóm cấp cao; cây dưới đây là phương án mở rộng, chưa seed, chưa thay quy tắc hoặc code.

### A. “Style vest” có nhiều ý nghĩa

| Trục phân loại             | Ví dụ                                         | Lưu ý khi thiết kế dữ liệu                                                                |
| -------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Kiểu cài áo                | Một hàng khuy, hai hàng khuy                  | Khác với số nút trên một hàng; có thể dùng làm Category con của mẫu                       |
| Số món của bộ              | Hai món, ba món                               | Không loại trừ một/hai hàng khuy; mô hình hiện tại có Gile là món thêm                    |
| Kiểu ve                    | Ve chữ K/notch, ve nhọn/peak, ve cổ sam/shawl | Tuỳ chọn May đo đã có kế hoạch riêng; chưa phải bộ lọc RTW đã triển khai                  |
| Phom                       | Ôm, Vừa, Rộng                                 | Đã là thuộc tính Sản phẩm trong thiết kế, không cần nhân cây Category                     |
| Trường phái/phong cách may | Anh, Ý, Mỹ                                    | Cần định nghĩa tiêu chí nếu cửa hàng muốn dùng; không tự suy từ nơi sản xuất hoặc tên Vải |
| Dòng trang phục lễ phục    | Tuxedo                                        | Cần chốt phạm vi, thuật ngữ và quan hệ với Bộ vest trước khi thêm mặc định                |

Một bộ có thể đồng thời là ba món, hai hàng khuy, ve nhọn và Phom Ôm. Đặt tất cả các trục đó ngang cấp thành Category lá làm việc chọn một `categoryId` bị mơ hồ. Cây đề xuất chọn một trục chính dưới mỗi nhóm; những đặc điểm khác là thông tin bổ sung, chưa mặc định mở thêm filter/API.

### B. Cây đề xuất: 20 Category, gồm 12 lá

```text
Âu phục
├── Bộ vest
│   ├── Bộ vest một hàng khuy
│   └── Bộ vest hai hàng khuy
├── Áo
│   ├── Áo vest
│   │   ├── Áo vest một hàng khuy
│   │   └── Áo vest hai hàng khuy
│   ├── Gile
│   │   ├── Gile một hàng khuy
│   │   └── Gile hai hàng khuy
│   └── Sơ mi
│       ├── Sơ mi cổ nhọn
│       ├── Sơ mi cổ xoè
│       └── Sơ mi cổ cài khuy
└── Quần
    └── Quần âu
        ├── Quần âu không ly
        ├── Quần âu một ly mỗi bên
        └── Quần âu hai ly mỗi bên
```

Ly trong ba nhóm Quần âu là ly gấp từ cạp, không phải đường là/ủi giữa ống quần. Kiểu ống đứng/côn/rộng và độ cao cạp là các trục khác, không tự đồng nhất với số ly hoặc Phom.

Dùng tên đầy đủ cho Category lá để slug sinh từ tên không bị trùng giữa Bộ vest, Áo vest và Gile; không tạo nhiều node cùng tên “Một hàng khuy”. Đây chỉ xử lý tính rõ ràng của tên trong cây đề xuất; vẫn phải đối chiếu dữ liệu hiện hữu trước khi khởi tạo.

Cây áp dụng để phân loại mẫu trưng bày. Không suy ra từ Category rằng mọi chi tiết của đơn May đo bị khoá; các tuỳ chọn và chi tiết chốt khi tư vấn vẫn theo BR-CAT-25. Việc gán Category hiện chỉ có thể dựa vào lựa chọn Admin; chưa có các trường có cấu trúc hoặc filter RTW cho hàng khuy/số ly/kiểu cổ.

### C. Các nhóm có thể bổ sung sau khi xác nhận có bán

- **Blazer:** không dùng từ này thay Áo vest đang được định nghĩa trong GLOSSARY. Nếu cửa hàng bán như một dòng riêng, cần chốt định nghĩa, Category và Loại trang phục phù hợp.
- **Tuxedo:** có thể tạo một nhánh lễ phục với các nhóm con nhất quán, thay vì đặt lẫn với một/hai hàng khuy ngang cấp. Không tự thêm enum hoặc ràng buộc nghiệp vụ khi chưa duyệt.
- **Sơ mi lễ phục/cổ cánh én, phụ kiện:** chỉ bổ sung nếu phù hợp hàng thực tế. Chưa đổi quyết định không chia Category chính theo dịp Cưới/Công sở.

Không cần bật tất cả node chỉ để menu có nhiều mục. Những nhóm chưa có mẫu/hàng được chuẩn bị nội dung và quyết định hiển thị sau; không mặc định triển khai cơ chế tự ẩn Category rỗng.

### D. Nguồn tham khảo kiểu dáng

Các nguồn bên ngoài xác nhận cách gọi và ví dụ phân loại, không tự trở thành yêu cầu của dự án:

- [Suitsupply: một và hai hàng khuy](https://suitsupply.com/en-mt/men/suits/singlebreasted).
- [Suitsupply: các kiểu Gile](https://suitsupply.com/en-gb/men/waistcoats).
- [Proper Cloth: không ly, một ly và hai ly](https://propercloth.com/reference/trouser-front-design-options-pleats/).
- [Charles Tyrwhitt: các kiểu cổ sơ mi](https://www.charlestyrwhitt.com/uk/about-our-collars.html).
- [Oliver Wicks: các trục kiểu dáng của suit](https://www.oliverwicks.com/article/suit-types) và [các trường phái/kiểu cắt](https://www.oliverwicks.com/article/the-ideal-fit).
- [Suitsupply: Tuxedo và suit](https://suitsupply.com/en-us/journal/tuxedo-vs-suit-for-men.html).

### E. Vòng chốt tiếp theo

1. Có dùng cây chi tiết theo thiết kế chính ở mục B, giữ ve/Phom/số món là thông tin bổ sung thay vì Category ngang cấp không? Đề xuất có.
2. Có giữ Blazer/Tuxedo và các nhóm ngoài năm Loại trang phục hiện tại ở danh sách mở rộng chờ xác nhận hàng thực tế không? Đề xuất có; chưa thêm vào bộ mặc định bắt buộc.

Chưa triển khai filter kiểu dáng, seed Category, chuyển Sản phẩm hiện có sang các lá mới hoặc đổi các enum. Khi cây được duyệt, việc thêm con vào lá đang có Sản phẩm vẫn phải chốt quy trình chuyển dữ liệu trước.

## Cập nhật 2026-12-12 — Hướng cải thiện sau nghiên cứu menu thực tế

**Hiện trạng cập nhật:** đã có báo cáo, nghiên cứu nguồn chính chủ và các cây tham khảo. Chưa áp dụng cây 20 Category theo kiểu dáng, chưa sửa code Category hoặc seed dữ liệu. Tài liệu này ghi đề xuất; không biến đề xuất thành tính năng đã triển khai.

Nguồn đầu vào mới là [nghiên cứu menu từ ảnh](../../research/formalwear-category-menu-from-screenshot.md). Menu ADAM STORE cho thấy những nhóm hàng rộng hơn năm Loại trang phục của dự án, nhưng không chứng minh schema Category hoặc cách gán nhiều nhóm của website đó.

### A. Điều chỉnh đề xuất trước

Cây 20 Category theo kiểu dáng là phương án đã đưa ra để thảo luận, chưa được duyệt. Sau nghiên cứu menu thực tế, đề xuất ưu tiên **nhóm hàng** làm cây Category chính, còn kiểu cài áo, ve, Phom và số món là các trục mô tả/lọc riêng. Điều này tiếp nối quyết định một Sản phẩm có một Category chính và tránh nhân các nhánh tổ hợp.

Ví dụ một Áo vest có Category Áo vest, kiểu hai hàng khuy, ve nhọn và thuộc nhóm giới thiệu Luxury. Các đặc điểm và nhóm giới thiệu này không cần cạnh tranh với nhau để lấy một `categoryId`.

### B. Các cải thiện đề xuất và trạng thái

| Cải thiện                                   | Giá trị                                                                                         | Trạng thái                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Chọn phạm vi cây mặc định theo hàng thực tế | Có thể tổ chức Bộ vest, Áo, Quần, Giày, Phụ kiện; mỗi nhóm có các nhóm con phù hợp              | Đang chờ xác nhận phạm vi; chưa tự nhận toàn bộ 16 mục trong ảnh vào MVP                            |
| Tách Category với nhóm giới thiệu           | Luxury, Hàng mới hoặc các nhóm biên tập có thể bổ sung cho Category chính của cùng một Sản phẩm | Đề xuất mới; chưa có tiêu chí Luxury hoặc quyết định về mô hình nhóm giới thiệu                     |
| Giữ kiểu dáng ở thông tin riêng             | Tránh Category tổ hợp theo hàng khuy × ve × Phom × số món                                       | Phom/ve/cổ đã có hướng Product riêng; metadata và filter RTW tương ứng chưa được triển khai         |
| Hoàn thiện quy tắc Danh mục lá              | Chặn gán vào cha; chốt cách thêm/chuyển con vào một lá đang có Sản phẩm                         | Gán vào lá đã được đồng ý; thao tác thay đổi cây còn cần chốt                                       |
| Hỗ trợ Admin nhìn cây và phụ thuộc          | Đường dẫn đầy đủ, số con/sản phẩm, tìm kiếm và thông báo cách xử lý                             | Đề xuất tiện ích; một số thông tin có thể suy ra từ dữ liệu hiện có, chưa quyết định thêm field/API |
| Bổ sung audit thao tác ghi                  | Có người thực hiện và giá trị trước/sau cho thay đổi Category, ảnh, dịch, ngôn ngữ              | Yêu cầu đã chốt, còn Ticket 89                                                                      |
| Chuẩn hoá đặc tả nghiệm thu                 | US-801 phản ánh tạo/cha/slug/ẩn/dịch/ảnh và quy tắc gán lá                                      | Cần cập nhật sau khi các quyết định mới được chốt; không sửa lịch sử các báo cáo cũ                 |

Giới tính và Phương thức bán tiếp tục là thuộc tính Sản phẩm. Không cần thêm trường Giới tính/Phom/Vải vào Category. Category có thể có các nhóm ngoài năm GarmentType; không tự thêm giá trị enum GarmentType chỉ vì thêm một Category.

### C. Các quyết định cần chốt tiếp

1. Có mở phạm vi cây tham khảo thành Bộ vest, Áo, Quần, Giày và Phụ kiện, chỉ đưa các nhóm cửa hàng thực sự bán vào danh sách mặc định hiển thị không? Đề xuất có; các nhóm thường phục trong ảnh chưa tự thuộc MVP.
2. Có giữ Luxury và các nhóm giới thiệu như Hàng mới bên ngoài Category phân loại chính, để một Sản phẩm vẫn thuộc một Category nhưng có thể được giới thiệu ở nhiều nhóm không? Đề xuất có. Nếu đồng ý, tiêu chí xếp nhóm và phạm vi triển khai được làm rõ ở vòng sau.
3. Với Category lá đã có Sản phẩm, có từ chối thêm/chuyển con vào đó và yêu cầu gán lại Sản phẩm trước, không tự chuyển hoặc phân loại thay Admin không? Đề xuất có cho MVP. Admin có thể chuẩn bị các lá đích ở vị trí khác, chuyển Sản phẩm rồi mới chuyển nhánh; chưa tự thực hiện quy trình này trên dữ liệu thật.

Những khả năng đã có như cây nhiều cấp, slug ổn định, dịch theo locale, ẩn nhánh, ảnh tuỳ chọn và xoá RESTRICT được giữ nguyên. Không có thay đổi schema, API, seed hay dữ liệu từ vòng phân tích này.

## Cập nhật 2026-12-12 — Xác nhận ba cải thiện Category

Chủ dự án trả lời “đồng ý” cho cả Q1–Q3 của vòng cải thiện sau nghiên cứu menu. Ba quyết định đã được ghi vào nguồn nghiệp vụ:

1. Phạm vi cây tham khảo là Bộ vest, Áo, Quần, Giày và Phụ kiện; chỉ nhóm cửa hàng thực sự bán được đưa vào bộ mặc định hiển thị. Chưa xác nhận danh sách hàng cụ thể của Giày/Phụ kiện hoặc tự nhập 16 mục tham khảo (BR-CAT-30).
2. Nhóm giới thiệu như Luxury/Hàng mới tách khỏi Category chính. Một Sản phẩm vẫn có một Category chính và có thể thuộc nhiều Nhóm giới thiệu. Chưa chốt tiêu chí Luxury, cách chọn thành viên, vòng đời hoặc lịch triển khai (BR-CAT-31).
3. Từ chối thêm/chuyển con vào Danh mục có Sản phẩm gán trực tiếp, kể cả Nháp/Ngừng bán; Admin phải gán lại trước. Không tự chuyển hoặc suy phân loại. Giữ quy tắc gán lá cả khi có thao tác đồng thời (BR-CAT-32).

Cập nhật này thay trạng thái “đang chờ xác nhận” của ba câu ở phần trước. Cây 20 mục theo kiểu dáng tiếp tục là phương án cũ chưa áp dụng; hướng mới ưu tiên nhóm hàng và tách các trục kiểu dáng. Không viết lại các phần lịch sử của báo cáo.

Đã đồng bộ GLOSSARY, BR-CAT-30–32, US-801, map Product Offerings và traceability. Những mục mới có trạng thái kiểm thử `Not assessed`, không kế thừa kết quả 81 test của code hiện có. Chưa sửa code, schema, seed hoặc dữ liệu; chưa thêm tính năng Nhóm giới thiệu.

Các quyết định còn mở ở vòng tiếp: có để việc triển khai Nhóm giới thiệu sau luồng Auth/Category/tạo Product cốt lõi không; nếu dữ liệu cũ có Sản phẩm gán vào cha, có rà soát và gán lại thủ công trước khi bật ràng buộc lá không. Đề xuất có cho cả hai; chưa xem đây là quyết định đã được chấp thuận.

Đã đồng bộ hai sơ đồ tạo Category và tạo Product với quy tắc đích BR-CAT-32, kèm SVG tương ứng. Sơ đồ thể hiện hành vi mục tiêu, không phải bằng chứng code đã có ràng buộc lá.

Bổ sung điểm còn mở: có cho Admin gán Sản phẩm vào Danh mục lá đang ẩn không? Đề xuất có, để chuẩn bị hàng trước khi mở nhánh; việc ẩn Category không tự ẩn Sản phẩm khỏi toàn bộ storefront theo BR-CAT-18. Đây chưa là quyết định đã chốt.

## Cập nhật 2026-12-12 — Chốt phạm vi, dữ liệu cũ và danh mục ẩn

Chủ dự án trả lời “đồng ý” cho cả ba câu của vòng tiếp theo. Cập nhật này thay trạng thái chờ xác nhận của các câu tương ứng ở phần trước:

1. **Nhóm giới thiệu để giai đoạn sau.** Giai đoạn hiện tại ưu tiên Auth, Category và tạo Product cốt lõi. Luxury/Hàng mới vẫn là khái niệm tách Category, nhưng chưa xây chức năng quản lý nhóm; tiêu chí và cách chọn thành viên sẽ làm rõ khi mở phạm vi đó (BR-CAT-31).
2. **Rà soát dữ liệu cũ trước khi bật ràng buộc lá.** Nếu có Sản phẩm gán trực tiếp vào cha, Admin gán lại thủ công vào các lá phù hợp. Chỉ bật sau khi kiểm tra không còn vi phạm; không tự suy phân loại hoặc tự chuyển. Đây là quy trình đã chốt, không phải kết quả đã kiểm tra dữ liệu thật (BR-CAT-32.2).
3. **Cho phép chọn lá đang ẩn.** Admin được gán Sản phẩm vào lá ẩn trực tiếp hoặc do tổ tiên bị ẩn. Điều này không tự đổi trạng thái Sản phẩm; Sản phẩm active vẫn có thể xuất hiện trong danh sách/tìm kiếm chung theo BR-CAT-07/18 (BR-CAT-32.1).

Đã đồng bộ quy tắc nghiệp vụ, US-801, traceability, map Product Offerings và ghi chú sơ đồ hoạt động. Không cần đổi cấu trúc hai sơ đồ: bước kiểm tra lá không yêu cầu nhánh phải hiển thị. Các SVG giữ nguyên trong vòng này.

Vòng quyết định về ba cải thiện này đã hoàn tất. Danh sách seed cụ thể vẫn cần đối chiếu hàng thực tế trước khi khởi tạo; tiêu chí Nhóm giới thiệu được hoãn cùng giai đoạn đó. Code, schema, seed và dữ liệu chưa thay đổi; chưa thực hiện rà soát/chuyển dữ liệu thật. Kiểm thử hành vi mới vẫn `Not assessed`.
