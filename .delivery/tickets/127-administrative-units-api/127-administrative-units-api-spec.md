# 127-administrative-units-api: Danh mục đơn vị hành chính 2 cấp — Spec

|  |  |
| --- | --- |
| Ticket | [127](../../../docs/supporting/plan/tasks/todo/127-administrative-units-api.md) |
| Linked docs | `modules/fulfillment.md` §2, §4, §10.2; `11-database.md` §4.9, §7; BR-ORD-04; ADR 0008, 0025 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Module mới `fulfillment` sở hữu danh mục 34 tỉnh/thành và 3.321 phường/xã sau 07/2025, nạp bằng migration. Storefront và CMS đọc qua hai endpoint công khai. Tính thử và sổ địa chỉ từ chối mã không có, không hoạt động hoặc phường lệch tỉnh. Ticket 32 dùng `wards` làm khoá ngoại. Giao lần đầu.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `provinces`, `wards`: `code` PK, `wards.province_code` FK có index, `name`, `is_active`; thuộc `fulfillment` | local | — | model, migration (Q5) | prisma | — |
| AC02 | Nạp danh mục từ file trong repo ghi nguồn và ngày lấy; chạy lại không trùng; đơn vị bị bỏ thì `is_active = false`, không xoá | local | — | file dữ liệu, script sinh SQL, migration (Q1, Q2, Q6) | prisma, scripts | — |
| AC03 | `GET /api/v1/provinces`: `{ code, name }` đang hoạt động, sắp theo tên tiếng Việt, public | local | — | controller, service (Q7, Q8) | fulfillment | — |
| AC04 | `GET /api/v1/provinces/{code}/wards`: `{ code, name }` đang hoạt động, sắp theo tên; tỉnh không có hoặc không hoạt động trả 404 | local | — | controller, service | fulfillment | — |
| AC05 | Hai endpoint trả header cho client và CDN cache; rate limit đủ cho một người chọn địa chỉ nhiều lần | local | — | `Cache-Control`, `@Throttle` (Q9, Q10) | fulfillment | — |
| AC06 | `POST /checkout/quote`, `POST`/`PATCH /me/addresses` trả 400 khi mã tỉnh, mã phường sai hoặc phường không thuộc tỉnh | local | — | `FulfillmentService.assertDeliveryArea` (Q3, Q4, Q11) | checkout, user-profile | — |
| AC07 | Hai path vào `docs/openapi/openapi.json`, không cần Bearer | local | — | sinh lại OpenAPI | docs/openapi | — |
| AC08 | Kiểm thử như ticket; fixture `79`/`26734` khớp danh mục đã nạp | local | — | `26734` không còn trong danh mục: đổi sang `26740` | test | — |
| AC09 | Cập nhật `fulfillment.md` §4 và `11-database.md` theo code | local | — | tài liệu canonical | docs | — |

To code: AC01–AC09. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /provinces` | new | 200 `[{ code, name }]` | AC03 |
| `GET /provinces/{code}/wards` | new | 200 `[{ code, name }]`; 404 | AC04 |
| `POST /checkout/quote` | changed | thêm 400 `invalid_province`, `invalid_ward` | AC06 |
| `POST /me/addresses`, `PATCH /me/addresses/{addressId}` | changed | thêm 400 `invalid_province`, `invalid_ward` | AC06 |

New errors to handle: 404 tỉnh không có hoặc không hoạt động; 429 quá 120 request/phút; 503 khi Redis lỗi (ADR 0008).

## 4. Screens / modules

- `fulfillment` (mới): port, adapter Prisma, `AdministrativeUnitService` cho endpoint, `FulfillmentService` là class công khai duy nhất.
- `checkout`, `user-profile`: gọi `FulfillmentService` trước khi tính hoặc ghi.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02 | Nguồn danh mục và người cập nhật | A bộ GitHub MIT; B file chính thức do người dùng đưa | A | A: v5.2.0; dev backend mở PR khi có nghị quyết mới | user 2026-12-24 | no |
| Q2 | AC02 | Cách nạp | A migration; B `db:seed`; C lệnh riêng | A: bảng trống làm checkout trả 400 mọi địa chỉ | A; ghi ngoại lệ vào prisma-conventions §5 | user 2026-12-24 | no |
| Q3 | AC06 | FK từ địa chỉ và đơn hàng | A chỉ kiểm ở ứng dụng; B `NOT VALID`; C đầy đủ | A: đơn cũ có mã `LEGACY` | A; sửa 11-database | user 2026-12-24 | no |
| Q4 | AC06 | `code` của lỗi 400 | A hai mã; B một mã; C không | A: client biết trường nào sai | A: `invalid_province`, `invalid_ward` | user 2026-12-24 | no |
| Q5 | AC01 | Cột ngoài bảng mục tiêu | A thêm `created_at`, `updated_at`; B không | A | A | 11-database §3.1; prisma-conventions | no |
| Q6 | AC02 | Một migration hay hai | A tách DDL và dữ liệu; B gộp | A: test chạy lại nguyên file dữ liệu để chứng minh không trùng | A | default: ticket "chạy lại không trùng" | no |
| Q7 | AC03, AC04 | `name` là tên đầy đủ hay tên ngắn | A "Phường Sài Gòn"; B "Sài Gòn" | A: phân biệt phường và xã cùng tên, dùng được trên địa chỉ giao | A | default: BR-ORD-04 | no |
| Q8 | AC03, AC04 | Nơi sắp theo tiếng Việt | A collator `vi` trong app; B `ORDER BY` | A: collation của DB khác nhau giữa các máy | A | default: ticket "sắp theo tên tiếng Việt" | no |
| Q9 | AC05 | Mức cache | — | `public, max-age=3600, s-maxage=86400`; chỉ ở 200, 404 không có | như đề xuất | default: ticket "danh mục ít đổi" | no |
| Q10 | AC05 | Mức rate limit | — | 120 request/phút mỗi IP mỗi route; Redis lỗi trả 503 như mọi route có `@Throttle` | như đề xuất | ADR 0008 | no |
| Q11 | AC06 | Đặt đơn có kiểm lại mã không | A không; B có | A: ticket chỉ nêu Tính thử và sổ địa chỉ; Tính thử hết hạn sau 15 phút | A | ticket Phạm vi | no |

New glossary terms: none.

## 7. Source change history

—
