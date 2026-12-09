---
status: done
pr: #98
blocked-by: []
---

# Hoàn thiện hợp đồng category cho CMS và store

## Yêu cầu

### Phạm vi được xác nhận ngày 2026-11-19

- Giữ cây loại sản phẩm, một category/product, Gender riêng, quyền hiện tại và RESTRICT.
- Slug chỉ sinh khi tạo từ tên Việt, ổn định khi đổi tên/cha/locale; giữ toàn bộ slug cũ, không thêm redirect hay sửa slug thủ công. Trùng slug khi tạo trả 409; tên hiển thị sau rename không phải unique identity.
- `name` là tên Việt để tương thích; `nameEn` là bản dịch Anh. Store `locale=vi|en` mặc định vi; `name` trả theo locale, `nameVi`/`nameEn` là dữ liệu gốc. Thiếu tiếng Anh fallback Việt.
- Tự dịch Google Cloud Translation Basic (người dùng chọn), không chặn lưu; manual edit được giữ khi đổi tên Việt và đánh dấu REVIEW. Retry là thao tác chủ động cho phép thay bản sửa tay bằng bản dịch mới.
- Hai ảnh độc lập tùy chọn: thumbnail và banner. Tái dùng Cloudinary, JPEG/PNG/WebP ≤5MB như upload sản phẩm, không ép crop/tỉ lệ ở BE. Không có ảnh trả null; cách hiển thị fallback do CMS/store quyết định.
- Ẩn cha ẩn nhánh, direct category URL/filtered products trả 404 khi category không hiển thị. Lọc cha gồm descendants hiển thị, bỏ các nhánh con ẩn. Sản phẩm vẫn xuất hiện ngoài bộ lọc category nếu thỏa quy tắc sản phẩm.
- Giữ sortOrder và move parent, không thêm batch drag reorder.

### API bổ sung

- GET categories và categories/:id: query locale vi|en, nội dung dịch và URL ảnh; không lộ khóa xử lý nền.
- POST/PATCH admin/categories: nameEn tùy chọn; null yêu cầu tự dịch; chuỗi không rỗng là sửa tay.
- POST admin/categories/:id/translation/retry: trả category PENDING, giữ bản Anh đang có đến khi dịch xong.
- POST admin/categories/:id/images/:slot/presign và PATCH cùng path bỏ /presign: slot thumbnail|banner; patch {storageKey} hoặc null để gỡ. Kiểm namespace, định dạng và dung lượng thật trước khi gắn.

### Nhất quán và vận hành

Category cũ được thêm nullable content và PENDING, giữ ids/slugs/parent/order/visibility. Worker polling chỉ bật khi có GOOGLE_TRANSLATE_API_KEY; đọc hàng đợi DB, lease có hạn, gọi HTTP ngoài transaction, conditional update theo version + lease để kết quả cũ không ghi đè. Lỗi đánh dấu FAILED; ADMIN retry. Rename tên Việt hủy bản dịch máy cũ; sửa tay chuyển MANUAL, đổi Việt sau đó chuyển REVIEW. Không tự dịch lại MANUAL/REVIEW khi khởi động. Backfill dùng chính các dòng PENDING theo batch nhỏ, có thể tắt bằng gỡ cấu hình. Không gọi dịch vụ thật trong test.

### Acceptance

1. Rename/move không đổi slug, locale không đổi URL identity.
2. Việt/Anh/manual/review/fallback/retry đúng contract; null/empty/locale sai được validate.
3. Worker không ghi đè sau rename/manual/retry/delete, khôi phục lease hết hạn, lỗi không chặn API ghi.
4. Ảnh đúng category và slot, kiểm file thực; gỡ ảnh null, quyền STAFF ghi bị chặn.
5. Hidden ancestors/descendants được xử lý nhất quán trên category và product filter; query không category giữ nguyên.
6. Prisma generate, lint, typecheck, unit, e2e, build và OpenAPI cập nhật; báo rõ kiểm tra nào thiếu điều kiện chạy.

### Trạng thái triển khai

Code và kiểm chứng BE hoàn tất và đã merge qua [PR #98](https://github.com/LuongCongThanh/be-demo/pull/98); xem [report](24-category-content.md#kết-quả).

### Ngoài phạm vi

Sửa ứng dụng CMS/store, cache invalidation xuyên ứng dụng, deploy, gọi dịch vụ có phí hoặc backfill DB môi trường thật. Không tự xoá object cũ khi thay ảnh vì có thể đang được request khác gắn lại; cần vận hành dọn object mồ côi riêng.

### Thiết kế đa ngôn ngữ đã chốt — chưa triển khai thay thế

Người dùng xác nhận “đồng ý” với luồng: nhập tên Việt một lần; tự dịch sang các ngôn ngữ cửa hàng được bật; CMS chỉ mở một bản dịch qua bộ chọn ngôn ngữ khi cần xem/sửa. Không yêu cầu nhập đồng thời nhiều ô. Khi tên gốc đổi, bản dịch đã sửa tay vẫn được giữ và đánh dấu cần rà soát.

Code hiện tại vẫn là bản Việt/Anh mô tả phía trên; các quyết định dưới đây là thiết kế cho lần mở rộng tiếp theo, chưa phải trạng thái code đã triển khai.

Người dùng tiếp tục xác nhận “đồng ý” cho cả hai câu hỏi về ngôn ngữ ban đầu và quản lý ngôn ngữ trong CMS:

- Dùng bảng `category_translations`, duy nhất theo `categoryId + locale`, thay vì thêm cột cho mỗi ngôn ngữ. Một category giữ cùng id/slug qua các ngôn ngữ.
- Ban đầu bật tiếng Việt và tiếng Anh; có thể mở rộng thêm ngôn ngữ.
- Admin bật/tắt ngôn ngữ trong CMS. Khi bật ngôn ngữ mới, dịch nền các category hiện có; chưa có bản dịch thì store fallback tên Việt.
- Khi tắt ngôn ngữ, giữ các bản dịch đã lưu để dùng lại sau.
- Nhập tên gốc tiếng Việt một lần. CMS dùng bộ chọn ngôn ngữ và một ô sửa bản dịch đang chọn; không dựng mười ô nhập bắt buộc cho mười ngôn ngữ.
- Giữ Google làm nhà cung cấp đã chọn; bản sửa tay được bảo vệ, đổi tên gốc đánh dấu cần rà soát. Không mở rộng dịch sang Product.

Phần triển khai cần chuyển dữ liệu Anh hiện có sang bảng bản dịch, bảo toàn override/trạng thái, và mở rộng lease/version/retry theo từng locale; bổ sung API cấu hình ngôn ngữ, cập nhật contract và kiểm thử migration tương thích. Kế hoạch thực hiện đã ghi tại [Giai đoạn B trong plan](24-category-content.md#giai-đoạn-b--mở-rộng-đa-ngôn-ngữ-đã-thống-nhất). Chưa áp migration hay sửa code cho phần mở rộng trong phiên thảo luận này.

## Kế hoạch

### Hướng dẫn tích hợp (`guide.md`)

CMS tiếp tục gửi name Việt. Có thể dùng contract per-locale bên dưới để đọc/sửa bản dịch; `nameEn` và retry cũ vẫn tương thích với locale `en`. Store thêm locale vào request categories, dùng name đã resolve; slug luôn giữ nguyên và locale phải nằm trong cache key. Ảnh: tạo category trước, presign theo id và slot, upload form thẳng Cloudinary rồi attach storageKey. Gỡ ảnh gửi storageKey:null. Hai consumer cần regenerate API client; BE không tự cập nhật cache ứng dụng.

#### Ví dụ API

Tạo: `POST /api/v1/admin/categories` với `{ "name": "Áo thun" }` → trạng thái PENDING, slug `ao-thun`. Sau dịch lưu nameEn `T-shirt`; nếu cần chỉnh tên theo cửa hàng thì PATCH với `{ "nameEn": "T-shirts" }` → MANUAL.

`GET /api/v1/categories/:id?locale=en` → name `T-shirts`, nameVi `Áo thun`, nameEn `T-shirts`, slug `ao-thun`. Với `locale=vi`, name `Áo thun`. Cả hai locale dùng cùng id/slug. CMS admin response luôn giữ name Việt. Store phải đưa locale vào cache key của request category.

Đổi Việt sang `Áo thun cotton` sau khi sửa Anh: giữ `T-shirts`, chuyển REVIEW. Admin sửa nameEn để xác nhận hoặc gọi retry để thay bằng dịch máy. Retry giữ tên hiện có cho tới thành công; nếu đã FAILED thì vẫn fallback Việt khi chưa có bản Anh.

#### Rollout

1. Sao lưu và áp migration trong môi trường đích bằng `npx prisma migrate deploy --config prisma7.config.ts`; không dùng reset. Generate/build/release BE mới trước consumer.
2. Chưa có key: để GOOGLE_TRANSLATE_API_KEY trống, dữ liệu cũ/mới PENDING và vẫn hoạt động với fallback Việt. Có thể nhập Anh thủ công.
3. Bật Cloud Translation Basic v2 trong Google Cloud project, giới hạn key cho API này, đặt quota theo ngân sách. Set GOOGLE_TRANSLATE_API_KEY phía server rồi restart; category PENDING được xử lý theo batch tối đa 10, timeout mỗi lần 10s. Không cần script backfill khác. MANUAL/REVIEW được bỏ qua. FAILED chỉ retry chủ động.
4. Đồng bộ contract `docs/openapi/openapi.json` cho consumer, triển khai CMS và store; kiểm tra cache theo locale, sửa Anh/retry, hai slot upload, điều hướng và lọc nhánh ẩn. BE chưa phát hành tag OpenAPI hay deploy trong phiên này.
5. Kiểm thử một category trong môi trường đích sau cấu hình key. Lượt test ở đây dùng fake vendor/storage; chưa xác minh credential hay bản dịch Google thật.

Tài liệu provider: [Google Cloud Translation text API](https://docs.cloud.google.com/translate/docs/translate-text). Worker nằm trong tiến trình API; cần một instance hoạt động để hàng đợi tiếp tục chạy. Tắt worker bằng bỏ key và restart; tên đã dịch vẫn được lưu.

#### Rollout tương thích locale (ticket 01)

`20261119100000_category_locale_translations` thêm `categories.source_version` và bảng
`category_translations`, sao chép duy nhất dòng `en` cho mỗi category. Mọi trạng thái
và tên đã sửa tay được giữ; lease cũ bị bỏ để worker mới có thể nhận lại PENDING.
`nameEn` và `translationStatus` của API là projection từ dòng `en`; request `nameEn`
cũ ghi vào cùng dòng này. Không cần consumers nhập lại bản dịch.

1. Dừng toàn bộ BE/worker bản cũ trước khi migrate; không cho tiến trình cũ ghi
   `categories.name_en`/`translation_*` trong hoặc sau rollout.
2. Sao lưu, chạy `prisma migrate deploy --config prisma7.config.ts`, generate client
   và build/phát hành BE mới. Không drop các cột legacy trong lần này; chúng chỉ còn
   là dữ liệu giữ lại, không được đồng bộ hay dùng làm nguồn đọc.
3. Khởi động BE mới. Thiếu Google key vẫn tạo PENDING bền vững; nhập Anh thủ công,
   đọc locale, sửa/retry và ảnh vẫn hoạt động. Khi có key, worker đọc/claim/ghi từng
   dòng dịch bằng sourceVersion + revision + lease, không gọi provider trong transaction.
4. Kiểm tra GET admin/store, sửa Việt sau MANUAL → REVIEW, và retry giữ tên hiện có
   đến khi dịch thành công. Không rollback chạy BE cũ vì cột legacy đã ngừng cập nhật;
   phục hồi cần bản BE tương thích bảng mới hoặc kế hoạch khôi phục dữ liệu riêng.

Ticket 01 chỉ chuyển Việt/Anh hiện có. API quản lý ngôn ngữ thuộc ticket 02.
Ticket 03 bổ sung API chỉnh sửa tay/retry riêng theo locale như bên dưới; không
cần nâng cấp schema hoặc bỏ contract `nameEn` cũ.

#### Ngôn ngữ category (ticket 02)

`vi` là ngôn ngữ nguồn và không thể tắt. Danh sách locale được hỗ trợ là allowlist
của BE; `vi` và `en` được seed idempotent. Locale bật/tắt không thay đổi slug hay
URL identity của category.

- Storefront: `GET /api/v1/languages` liệt kê locale đang bật.
- CMS: `GET /api/v1/admin/languages` đọc cấu hình; `PATCH /api/v1/admin/languages/:locale`
  với `{ "enabled": true }` hoặc `{ "enabled": false }` yêu cầu quyền category manage.
- Storefront: `GET /api/v1/categories` và `GET /api/v1/categories/:id` nhận
  `?locale=...`; mặc định `vi`, locale không hợp lệ/chưa bật trả 400, tên thiếu
  bản dịch fallback về tiếng Việt.

Khi bật locale, các category hiện có được đưa vào durable queue. Worker dịch tối đa
10 bản dịch mỗi batch và tiếp tục từ dữ liệu đã lưu sau khi process khởi động lại.
Tạo category và bật locale dùng chung transaction lock: nếu tạo trước, backfill
sẽ thấy category; nếu bật trước, thao tác tạo sẽ đọc locale đã bật. Tắt locale
không xóa bản dịch; bật lại giữ `MANUAL`/`REVIEW` và đưa bản máy lỗi thời về
`PENDING`. Generation ngăn kết quả của lần bật cũ ghi đè trạng thái mới.

Integration test dùng fake provider cho `fr`, `de`, `es`; không gọi Google Cloud
Translation và không cần API key thật.

#### Biên tập bản dịch theo locale (ticket 03)

- `GET /api/v1/admin/categories/:id/translations` trả danh sách
  `{ locale, name, status, updatedAt }`; STAFF/ADMIN có quyền category view được
  đọc. Lease, revision, generation và source version là chi tiết worker, không
  thuộc contract CMS.
- `PATCH /api/v1/admin/categories/:id/translations/:locale` yêu cầu body có
  `name`: chuỗi không rỗng (được trim) lưu bản sửa tay/MANUAL; `null` xóa override
  và xếp hàng dịch lại/PENDING. Thiếu `name`, chuỗi rỗng, `vi`, locale không hỗ
  trợ hoặc locale đang tắt trả 400.
- `POST /api/v1/admin/categories/:id/translations/:locale/retry` xếp lại locale
  đang bật, giữ tên cũ cho tới khi worker hoàn tất và cho phép thay bản sửa tay
  tại locale đó. Ba route yêu cầu permission category view/manage tương ứng; ID
  category không tồn tại trả 404.
- Đổi tên nguồn Việt giữ MANUAL/REVIEW của từng locale và chuyển chúng sang
  REVIEW; bản máy cũ được xóa và đưa về PENDING. Một edit/retry chỉ tăng revision
  của locale đích. Cập nhật nameEn/retry endpoint tương thích cũ thao tác đúng
  dòng `en` này.
- CMS: hiển thị danh sách locale/trạng thái, chọn một locale cho một ô sửa; gửi
  đúng `name` hoặc `null`, và chỉ gọi retry khi người dùng muốn dịch đè override.
  Store tiếp tục gửi locale nội dung category được bật và phải phân tách cache
  theo locale; BE trả name đã resolve, fallback tiếng Việt nếu bản dịch chưa có.

### Kế hoạch (`plan.md`)

#### Giai đoạn A — bản Việt/Anh đã triển khai

1. Audit CRUD/tree/product filtering và upload có sẵn; ghi contract và migration additive.
2. Slug ổn định; thêm nameEn, trạng thái và version/lease; API locale và response mapper.
3. Google adapter + worker DB lease, retry ADMIN, chống stale results và optimistic conflict khi sửa.
4. Hai ảnh qua Cloudinary presign/attach, không dựng lại media infrastructure.
5. Sửa product query cho nhánh hiển thị; giữ tìm kiếm toàn catalog.
6. Unit tests lifecycle/race/provider/media, HTTP e2e category/locale/permission/filter. Migrate DB test cô lập, không reset DB hiện có.
7. Generate OpenAPI; cập nhật business rules, module/database docs, report và tracker. CMS/store cần regenerate client từ contract BE mới.

#### Giai đoạn B — mở rộng đa ngôn ngữ đã thống nhất

Ticket 01 (mô hình bản dịch theo locale) và ticket 02 (bật/tắt ngôn ngữ, worker
và backfill) đã hoàn tất ở BE. Ticket 03 về editorial translations và bàn giao
consumer CMS/store vẫn còn trong phạm vi kế hoạch.

Đầu vào: các xác nhận ở phần thiết kế đa ngôn ngữ trong [spec](24-category-content.md). Chỉ mở rộng nội dung Category; không tự dịch chữ giao diện, Product hoặc bổ sung locale UI của store.

##### 1. Dữ liệu và chuyển đổi tương thích

- Giữ categories.name làm nguồn Việt và giữ nguyên id/slug/parent/order/visibility/media.
- Thêm danh sách ngôn ngữ với locale, tên hiển thị, cờ enabled; seed Việt/Anh idempotent. Tiếng Việt là nguồn bắt buộc, không cho tắt.
- Thêm category_translations: categoryId, locale, name nullable, trạng thái, sourceVersion, revision, leaseUntil, timestamps; unique(categoryId, locale), FK và index cho worker. Version nguồn trên category tăng khi tên Việt đổi; revision bản dịch tăng khi sửa tay/retry.
- Migration additive chuyển nameEn/trạng thái sang dòng en, giữ MANUAL/REVIEW/FAILED và giá trị hiện có; lease đang chạy không tái sử dụng. Không sửa/xóa migration trước, không drop cột cũ ngay.
- Giữ nameEn/translationStatus của API cũ làm projection của dòng en; request nameEn cũ ghi vào dòng en. Một nguồn dữ liệu bản dịch duy nhất. Chỉ gỡ cột/API cũ ở lần cleanup sau khi consumers đã chuyển.
- Không chạy đồng thời worker cũ và mới trong rollout; dừng worker cũ, migrate, rồi chạy bản mới. Dữ liệu pending có thể dịch lại an toàn.

##### 2. API và quyền

- Public GET /languages trả ngôn ngữ đang bật; ban đầu vi/en. Việc này mô tả locale nội dung category, không bảo đảm giao diện store đã có bản dịch cho locale đó.
- Admin GET /admin/languages và PATCH /admin/languages/:locale {enabled}; reuse quyền category view/manage. Giới hạn locale theo danh sách provider hỗ trợ, không nhận mã tùy ý rồi gọi dịch vụ.
- GET /categories và /categories/:id nhận locale được bật, default vi; name đã resolve, fallback Việt khi thiếu bản dịch. Locale không hợp lệ/chưa bật trả 400; giữ các trường compatibility hiện có.
- Admin GET /admin/categories/:id/translations trả các bản dịch kèm trạng thái để chọn locale; PATCH /admin/categories/:id/translations/:locale {name} sửa tay, name:null yêu cầu tự dịch lại; POST .../:locale/retry cho retry chủ động.
- Retry cũ không có locale tiếp tục nhắm en. Update tên Việt giữ bản sửa tay từng locale và đánh dấu REVIEW, queue lại bản máy cho các ngôn ngữ bật.
- Ghi request/response/error cụ thể trong DTO/OpenAPI và guide trước khi đổi consumer.

##### 3. Worker và bật/tắt ngôn ngữ

- Google adapter nhận target locale. Worker claim và complete theo từng bản dịch, kiểm tra sourceVersion/revision/lease để bỏ kết quả cũ.
- Lưu tên Việt không chờ provider. Bật thêm locale tạo công việc nền cho category thiếu bản dịch theo batch; có thể tiếp tục sau restart. Dùng unique/upsert chống queue trùng khi bật lại hoặc tạo category đồng thời.
- Giữ bản dịch khi tắt locale, ngừng claim công việc locale đó. Bật lại giữ MANUAL; bản máy lỗi thời queue lại, bản tay lỗi thời đánh dấu REVIEW.
- Thiếu key: worker tắt, không mất công việc; lỗi provider -> FAILED, retry theo locale. Không gọi HTTP trong transaction.

##### 4. Kiểm chứng BE

- Migration trên DB tạm có dữ liệu bản cũ: ids/slugs/tên Anh/manual/review được giữ, adapter compatibility đọc/ghi cùng dữ liệu mới.
- Ba locale thử nghiệm: tạo/đổi tên nguồn, sửa tay một locale, các locale khác dịch độc lập; thiếu bản dịch fallback Việt.
- Bật/tắt/bật lại locale, backfill sau restart, category được tạo đồng thời với enable; không xóa bản dịch hay tạo duplicate.
- Kết quả dịch cũ sau rename/manual/retry/delete/disable không làm sai trạng thái; nhiều worker không cùng commit công việc đã mất lease.
- Quyền, input sai, chặn tắt locale nguồn; unit + HTTP/integration PostgreSQL, lint/typecheck/build và regenerate OpenAPI. Fake provider/storage trong test.

##### 5. Bàn giao consumers sau khi BE ổn định

- CMS: quản lý bật/tắt locale, form tên Việt, dropdown locale + một ô sửa bản dịch, trạng thái/retry theo locale. Tái dùng ảnh và quản trị cây có sẵn.
- Store: đọc locale được hỗ trợ trong giao diện hiện có, gửi locale cho category và đưa locale vào cache key; dùng name đã resolve, giữ slug/breadcrumb/filter.
- Nghiệm thu BE → CMS → store với Việt/Anh trước. Nếu thêm ngôn ngữ giao diện mới, tạo phạm vi riêng cho bản dịch UI/router/formatting; bật dịch category không tự hoàn thành phần đó.

#### Bước tiếp theo

Tiếp tục với ticket 03 về editorial translations theo locale, sau đó bàn giao
contract cho CMS/store và nghiệm thu luồng end-to-end. Các quyết định sản phẩm
trong spec đã được xác nhận; không cần hỏi lại.

## Kết quả

### Báo cáo triển khai BE category — 2026-11-19 (`report.md`)

**Trạng thái:** PR #98 đã hợp nhất; task cha đã đóng cho phạm vi BE.

#### Kết quả

Đã triển khai tại working tree: slug ổn định; tên Việt/Anh và locale/fallback; Google translation adapter + durable worker trên category row; editorial override/review/retry; hai slot ảnh qua Cloudinary; visibility cho bộ lọc category; serialization chống cycle do move đồng thời; migration additive và OpenAPI mới.

Bản dịch không chặn lưu, không cần Redis/queue service mới. Kết quả dịch chỉ ghi khi version/status/lease còn khớp. Manual/REVIEW không tự backfill. Public response không lộ lease/version/storage keys; admin response có trạng thái và keys phục vụ quản trị. Không tạo taxonomy mới hay sửa Product translation.

#### Kiểm chứng

- `prisma generate` và `prisma format --config prisma7.config.ts`: pass.
- `npm run typecheck`, `npm run openapi:write` (gồm Nest build): pass.
- `npm test`: 36 file, 271 test pass.
- `npm run test:e2e`: 20 file pass, 185 test pass; 1 file/test SMTP thật skipped theo cấu hình opt-in sẵn có.
- E2E chạy trên PostgreSQL 17 trong container tạm độc lập, apply toàn bộ 17 migration + seed; đã dọn container sau test. DB local cấu hình port 5433 không hoạt động nên không sử dụng hay thay đổi DB đó.
- HTTP category/product tests xác minh locale/manual/review/fallback/retry, validation, permission, slot ảnh, move đối nghịch đồng thời, descendants hiển thị, hidden ancestors và global search.
- Integration test dùng PostgreSQL thật cho claim/complete và sửa dữ liệu trong lúc provider chờ: rename/manual/retry/delete đều không bị kết quả cũ ghi đè; successful translation lưu và phục vụ locale Anh.
- Unit tests provider/storage dùng fake HTTP/storage, có nhánh lỗi và invalid content; không gọi Google/Cloudinary thật.
- Lint exit 0, có warning `no-explicit-any` đã có ở `email-throttler.guard.ts` ngoài phạm vi category. Format các file TS thay đổi và `git diff --check`: pass.

#### Bàn giao và giới hạn

- [Spec](24-category-content.md), [plan](24-category-content.md#kế-hoạch), [hướng dẫn API và rollout](24-category-content.md#kế-hoạch); contract ở `docs/openapi/openapi.json`.
- Chưa apply migration môi trường người dùng, chưa bật dịch có phí, chưa có credential Google thật và chưa deploy. Cần migrate deploy trước khi chạy BE mới, sau đó cấu hình GOOGLE_TRANSLATE_API_KEY nếu muốn bật worker. Không có key vẫn dùng tên Việt/nhập Anh thủ công được.
- Chưa gọi Google/Cloudinary thật để nghiệm thu credential/chất lượng dịch/upload. Retry FAILED là chủ động; worker cần tiến trình BE hoạt động.
- CMS/store cần regenerate client và tích hợp locale/media/trạng thái dịch; UI/caching xuyên ứng dụng chưa nằm trong nghiệm thu BE này.
- Ảnh tháo/thay không xóa object cũ ngay để tránh race với request gắn lại; dọn object mồ côi là việc vận hành riêng.
- PR #98 đã hợp nhất toàn bộ ticket BE 01–03; không thay các chỉnh sửa có sẵn của người dùng ở tài liệu module/layout.

### Metric 24 (`metric.md`)

#### Kiểm chứng thực tế theo báo cáo ticket

| Hạng mục  | Kết quả                                                       |
| --------- | ------------------------------------------------------------- |
| Lint      | Pass; một warning `no-explicit-any` ngoài phạm vi category    |
| Typecheck | Pass                                                          |
| Unit      | Ticket 03: 275 tests pass across 37 files                     |
| E2E       | Ticket 03: 190 tests pass, 1 skipped, across 25 passing files |
| Build     | Pass                                                          |
| OpenAPI   | Pass; contract generated đã khớp                              |

#### Rollout chưa đo

- Credential Google Translation thật.
- Upload Cloudinary thật.
- Migration/deploy môi trường người dùng.
- Tích hợp CMS/store end-to-end.

Không ghi số ước lượng cho các hạng mục trên.

## Issue

### Ticket 01 — kết quả local (2026-11-19) (`issues/01-locale-translation-compatibility-report.md`)

Triển khai tại branch `feature/category-locale-compat`, dựa trên integration baseline
`b838c94`. Commit triển khai: `f3b7ca7` (`feat(catalog): migrate English category content to locale translations`).
Đã merge tip `integration/category-multilingual` trước bàn giao (already up to date).
Không push, không PR theo workflow local đã được cho phép; trường `pr` để trống.
Task cha vẫn in-progress, các ticket ngôn ngữ/editorial tiếp tục theo dependency.

#### Hành vi hoàn tất

- Migration additive tạo PK `(category_id, locale)`, sao chép tên/trạng thái Anh của
  mọi category (PENDING/null, TRANSLATED, MANUAL, REVIEW, FAILED), giữ version cũ
  làm revision và bỏ lease cũ. Giữ id/slug/tên Việt/parent/order/visibility/media.
- Tên Việt là nguồn với `sourceVersion`; revision/lease thuộc từng bản dịch.
  Create/update/retry và worker ghi bảng mới; các cột legacy giữ nguyên nhưng
  không dùng làm nguồn đọc/ghi độc lập.
- `nameEn`/`translationStatus` của admin và store tiếp tục contract cũ dưới dạng
  projection `en`, gồm cả response gắn ảnh. Slug, fallback, manual/review và retry
  giữ nguyên. Seed tạo dòng dịch idempotent, không xóa chỉnh sửa hiện có.
- Worker không chặn API, chỉ dịch `en` PENDING, bảo vệ bằng sourceVersion + revision
  - lease. Không commit kết quả cũ sau rename/manual/retry/delete; thiếu key giữ
    pending, lỗi provider chuyển FAILED. Không gọi provider/storage thật trong test.
- OpenAPI, schema/module docs và hướng dẫn rollout cập nhật. Bắt buộc dừng writer
  cũ trước migration; không rollback bằng BE cũ sau khi bảng legacy ngừng cập nhật.

#### Kiểm chứng

TDD tại seams đã thống nhất: migration PostgreSQL; HTTP với PostgreSQL; unit adapter/service hiện có.
Đã ghi nhận red → green cho migration thiếu, projection legacy bị poison, và worker
cần ghi bảng mới trước khi triển khai tương ứng.

- `prisma format`, `prisma generate --config prisma7.config.ts`: pass; client sinh
  riêng trong worktree, chỉ node_modules được symlink.
- Apply sạch toàn bộ 18 migration + seed trên PostgreSQL 17 Docker tạm: pass.
- `prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema --exit-code`: pass, no difference.
- `npm test`: 36 files / 271 tests pass.
- `npm run test:e2e`: 21 files / 187 tests pass; 1 file / 1 test SMTP thật skipped
  theo opt-in sẵn có. Bao gồm 30 HTTP category tests và migration fixture đủ 5 trạng thái.
- `npm run lint`: pass; warning `no-explicit-any` có sẵn tại email-throttler.guard.ts.
- `npm run typecheck`, `npm run openapi:write` (gồm Nest build), `git diff --check`: pass.
- Migration test chạy các migration Giai đoạn A trong schema tạm, tạo fixtures cũ,
  áp migration mới và xác minh parent/identity/media/names/status/revision/lease cùng
  uniqueness của locale. HTTP test cố ý thay cột retired để chứng minh responses
  chỉ đọc bảng mới; worker race tests dùng conditional writes PostgreSQL thật.

Chỉ dùng container PostgreSQL cô lập, không thay DB có sẵn, không deploy hay bật key.
API quản lý ngôn ngữ, backfill locale mới và editorial per-locale thuộc ticket sau.

### Chuyển bản dịch Anh sang mô hình theo locale (`issues/01-locale-translation-compatibility.md`)

Parent: [Hoàn thiện hợp đồng category cho CMS và store](24-category-content.md)
Plan: [Giai đoạn B — mở rộng đa ngôn ngữ](24-category-content.md#kế-hoạch)
Readiness: ready-for-agent

#### What to build

Admin và store tiếp tục tạo, đọc, sửa và tự dịch category Việt/Anh sau khi chuyển bản dịch Anh sang dữ liệu theo locale. Dữ liệu và API hiện có vẫn dùng được, không phải nhập lại bản dịch.

#### Blocked by

Không có blocker ticket; dùng baseline Giai đoạn A hiện có.

#### Acceptance criteria

- [x] Migration additive chuyển tên Anh và trạng thái hiện có sang bản dịch en duy nhất theo categoryId + locale; giữ bản sửa tay, REVIEW, FAILED và dữ liệu chưa dịch. Không sửa migration cũ hoặc drop cột cũ trong ticket này.
- [x] Giữ id/slug/tên Việt/parent/order/visibility/media; category name Việt là nguồn. Có version nguồn và revision/lease từng bản dịch để ngăn kết quả cũ ghi đè.
- [x] Create/update/read/retry Việt/Anh hiện có và worker đều dùng bảng bản dịch mới; nameEn và translationStatus cũ là projection/adapter tương thích, không có hai nguồn dữ liệu hoạt động độc lập.
- [x] Worker dịch Anh vẫn chạy không chặn lưu, bảo vệ bản sửa tay và bỏ kết quả cũ sau rename/manual/retry/delete; thiếu key không mất công việc.
- [x] Migration được kiểm tra trên PostgreSQL tạm có dữ liệu Giai đoạn A cho các trạng thái; HTTP tests kiểm chứng luồng tạo/đọc/sửa/retry và contract cũ.
- [x] Unit/integration liên quan, lint, typecheck, build pass; OpenAPI và hướng dẫn rollout được cập nhật cùng thay đổi.

#### Notes

Tiền đề là bản Việt/Anh Giai đoạn A đang có trong working tree, không phải trạng thái done của toàn bộ task cha (task cha còn chứa Giai đoạn B). Đối chiếu và giữ các chỉnh sửa có sẵn; cố định baseline trước khi triển khai ticket. Khi rollout phải dừng worker cũ trước migration/chạy worker mới; không cho bản BE cũ tiếp tục ghi cột legacy. Việc gỡ cột/API cũ nằm ngoài ticket và chờ consumers chuyển xong.

#### Báo cáo

Đã hoàn tất và kiểm chứng local theo workflow integration được cho phép; không tạo PR/push. Xem [báo cáo ticket 01](24-category-content.md#issue). Task cha vẫn in-progress.

### Implementation report — Bật/tắt ngôn ngữ và tự dịch category (`issues/02-language-enablement-backfill-report.md`)

#### Kết quả

- Dùng chung PostgreSQL transaction advisory lock khi tạo category và bật/tắt locale; locale được đọc trong transaction tạo category để không bỏ sót category trong race.
- Giữ backfill bền vững qua `CategoryTranslation` rows; worker xử lý batch tối đa 10 và kiểm tra locale generation trước khi claim/commit.
- Bổ sung HTTP/E2E coverage cho ba locale với fake provider: permission, validation, fallback, race enable/create, disable/re-enable, giữ MANUAL/REVIEW, đổi tên nguồn và worker instance mới.
- Cập nhật [hướng dẫn tích hợp](24-category-content.md#kế-hoạch) và contract OpenAPI.

#### Kiểm chứng

- `npm test`: 37 files, 275 tests pass.
- `npm run typecheck`, `npm run lint`, `npm run build`: pass. Lint giữ nguyên warning `no-explicit-any` ngoài phạm vi tại `email-throttler.guard.ts`.
- GitHub Actions trên [PR #96](https://github.com/LuongCongThanh/be-demo/pull/96), run [44794397871](https://github.com/LuongCongThanh/be-demo/actions/runs/44794397871): build, docs-links, E2E, lint, OpenAPI contract, typecheck và unit test đều pass.
- E2E local không chạy vì `.env` trỏ tới database chưa được xác nhận là test-only; CI chạy trên PostgreSQL test DB riêng.

### Bật/tắt ngôn ngữ và tự dịch category (`issues/02-language-enablement-backfill.md`)

Parent: [Hoàn thiện hợp đồng category cho CMS và store](24-category-content.md)
Plan: [Giai đoạn B — mở rộng đa ngôn ngữ](24-category-content.md#kế-hoạch)
Readiness: ready-for-agent
Status: done · PR: [#96](https://github.com/LuongCongThanh/be-demo/pull/96)

#### What to build

Admin bật một ngôn ngữ nội dung category và store có thể đọc tên category theo ngôn ngữ đó. Category cũ và mới được tự dịch nền, thiếu bản dịch dùng tên Việt; tắt ngôn ngữ không xóa bản dịch.

#### Blocked by

[Chuyển bản dịch Anh sang mô hình theo locale](24-category-content.md#issue)

#### Acceptance criteria

- [x] Danh sách ngôn ngữ được lưu và seed vi/en idempotent. Admin xem/bật/tắt bằng quyền category view/manage; public chỉ liệt kê các ngôn ngữ đang bật. Không cho tắt tiếng Việt làm nguồn.
- [x] Locale được kiểm tra theo danh sách provider hỗ trợ; không nhận mã tùy ý để gửi tới Google. Locale category không hợp lệ hoặc chưa bật trả 400; thiếu locale mặc định vi.
- [x] Public category tree/detail resolve name theo locale đang bật, fallback Việt, giữ id/slug/sắp xếp và quy tắc nhánh ẩn; các trường compatibility Anh tiếp tục đúng.
- [x] Bật locale tạo công việc dịch nền cho category hiện có theo batch, tiếp tục được sau restart; category tạo đồng thời với enable không bị bỏ sót; bật lặp không tạo bản dịch trùng.
- [x] Worker gọi Google với target locale, claim/complete theo bản dịch. Tắt locale ngừng claim, kết quả đang chạy không commit sau khi locale bị tắt; bật lại không cho kết quả của lần bật cũ ghi đè.
- [x] Tắt không xóa bản dịch; bật lại giữ bản sửa tay, đánh dấu REVIEW nếu nguồn đổi, và queue lại bản máy lỗi thời. Đổi tên Việt xử lý các locale độc lập; thiếu key giữ pending, lỗi provider đánh dấu FAILED từng locale.
- [x] HTTP/integration kiểm chứng ít nhất ba locale với fake provider, enable/disable/re-enable/restart và race tạo category; kiểm quyền, validation và fallback.
- [x] Unit/integration liên quan, lint, typecheck, build pass; OpenAPI và hướng dẫn API/cấu hình ngôn ngữ được cập nhật.

#### Notes

Phạm vi là nội dung Category. Không tự dịch chữ giao diện, Product, hoặc bổ sung locale router/formatting cho store. Không gọi dịch vụ có phí trong test; reuse adapter Google và cơ chế nhất quán đã có ở ticket trước.

#### Report

See [implementation report](24-category-content.md#issue).

### Ticket 03 — kết quả local (2026-11-21) (`issues/03-editorial-translations-per-locale-report.md`)

#### Hành vi hoàn tất

- Bổ sung DTO/Swagger cho `PATCH` bản dịch theo locale: bắt buộc có `name`,
  trim chuỗi, chặn chuỗi rỗng; `null` yêu cầu dịch lại.
- `GET /admin/categories/:id/translations` trả locale/name/status/updatedAt
  cho CMS, không lộ lease/revision/source/generation.
- `PATCH` và `POST .../translations/:locale/retry` dùng chung advisory lock
  locale/category, row-lock category, validate locale đang bật và không cho
  override `vi`.
- Edit/retry conditional theo `(categoryId, locale)`, revision, source version
  và enable generation; kết quả worker cũ không ghi đè sau edit/rename/retry,
  disable hoặc delete.
- Contract compatibility cũ `nameEn` và retry English tiếp tục chiếu đúng dòng
  `en`; category creation cũng ghi enable generation cho mọi locale được bật.
- Hướng dẫn CMS/store và tài liệu module/tracker ticket được cập nhật.

#### Kiểm chứng

- `npm run lint`: pass; còn một warning `no-explicit-any` tại
  `src/modules/identity/auth/guards/email-throttler.guard.ts`.
- `npm run typecheck`: pass.
- `npm run test`: 275 tests pass across 37 files.
- `npm run test:e2e`: 190 tests pass, 1 skipped, across 25 passing files and
  1 skipped file; run against an isolated PostgreSQL 17 database.
- `npm run build`: pass.
- `npm run openapi:write`: pass; generated
  `docs/openapi/openapi.json` matches the committed contract.
- Provider/storage trong test đều fake; không gọi Google hoặc Cloudinary thật.

#### Giới hạn chưa nghiệm thu

- Credential Google Translation thật và deploy rollout không được kích hoạt.
- Không sửa CMS/store UI; tài liệu bàn giao mô tả contract và cache locale.
- Theo dõi triển khai trong PR [#98](https://github.com/LuongCongThanh/be-demo/pull/98).

### Sửa tay và retry bản dịch theo ngôn ngữ (`issues/03-editorial-translations-per-locale.md`)

Parent: [Hoàn thiện hợp đồng category cho CMS và store](24-category-content.md)
Plan: [Giai đoạn B — mở rộng đa ngôn ngữ](24-category-content.md#kế-hoạch)
Readiness: ready-for-agent
Status: done · PR: [#98](https://github.com/LuongCongThanh/be-demo/pull/98) · Blocked-by: `02-language-enablement-backfill`

#### What to build

CMS có đủ API để quản trị viên chọn một ngôn ngữ, xem trạng thái và sửa một bản dịch tên category hoặc yêu cầu dịch lại, trong khi các bản dịch khác vẫn độc lập.

#### Blocked by

[Bật/tắt ngôn ngữ và tự dịch category](24-category-content.md#issue)

#### Acceptance criteria

- [x] Admin đọc các bản dịch tên category kèm locale và trạng thái; PATCH theo locale sửa tay tên không rỗng, null xóa override và yêu cầu tự dịch; retry theo locale giữ tên hiện có tới khi thành công.
- [x] API mới dùng quyền category view/manage, trả 404 cho category không tồn tại và validate locale/input rõ ràng. Không ghi bản dịch riêng cho vi qua API target: tên Việt vẫn sửa qua API tên nguồn.
- [x] Đổi tên Việt giữ bản sửa tay ở từng locale và chuyển REVIEW; sửa bản dịch một locale không thay tên/trạng thái/revision của các locale còn lại.
- [x] Retry chủ động chỉ cho phép thay bản sửa tay ở locale được chọn khi dịch thành công. Endpoint retry cũ tiếp tục nhắm en; legacy nameEn và API bản dịch en đọc/ghi cùng một dữ liệu.
- [x] Race rename/manual/retry/delete/disable và nhiều worker được kiểm chứng bằng conditional writes trên PostgreSQL thật, không chỉ kiểm hình dạng mock.
- [x] Nghiệm thu cuối luồng ba locale: nhập Việt một lần → tự dịch → sửa một locale → đổi nguồn → review → retry → bật/tắt/bật lại; bảo toàn slug, quyền, visibility và ảnh.
- [x] Chạy toàn bộ test phù hợp và các kiểm tra lint/typecheck/build; regenerate OpenAPI, ghi report phân biệt code đã kiểm chứng với provider/deploy chưa nghiệm thu.
- [x] Hướng dẫn bàn giao CMS mô tả dropdown locale + một ô sửa/trạng thái/retry; store gửi locale, cache có locale và fallback đúng. Không sửa ứng dụng CMS/store trong ticket BE này.

#### Notes

Không xóa dữ liệu/cột compatibility ở lần này. Không thêm Product translation, UI i18n hoặc cơ chế dọn media. Provider/storage được fake trong test. Không cần Google key thật để hoàn thành kiểm chứng BE; nghiệm thu credential thực tế là bước rollout riêng.

#### Báo cáo

Đã hoàn tất triển khai và kiểm chứng cục bộ; xem [báo cáo ticket 03](24-category-content.md#issue). Không tạo PR/push; task cha vẫn in-progress.

### Ticket BE — Giai đoạn B của category (`issues/README.md`)

Các ticket này là phần việc con của task category, không phải task được đánh số riêng. Trạng thái dùng todo/in-progress/done theo tracker BE; readiness không thay thế trạng thái. blocked-by trong frontmatter dùng tên file cùng thư mục (không có .md). Chỉ bắt đầu khi các blocker đã done; cập nhật trạng thái file và bảng chỉ mục cùng lúc. Đóng ticket theo quy ước report/PR của repo, không tự đóng task cha.

| Ticket                                                                       | Status | Blocked by                           |
| ---------------------------------------------------------------------------- | ------ | ------------------------------------ |
| [Chuyển bản dịch Anh sang mô hình theo locale](24-category-content.md#issue) | done   | —; baseline Giai đoạn A hiện có      |
| [Bật/tắt ngôn ngữ và tự dịch category](24-category-content.md#issue)         | done   | —                                    |
| [Sửa tay và retry bản dịch theo ngôn ngữ](24-category-content.md#issue)      | done   | Bật/tắt ngôn ngữ và tự dịch category |

Mỗi ticket là một hành vi BE có thể kiểm chứng, gồm migration/service/API/worker liên quan, test và contract; không chia ticket chỉ để dựng một tầng. Các kiểm tra tổng hợp và bàn giao nằm trong ticket cuối, còn từng ticket phải có kiểm chứng riêng.
