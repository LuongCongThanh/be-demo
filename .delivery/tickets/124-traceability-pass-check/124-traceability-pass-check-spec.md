# 124-traceability-pass-check: Kiểm ô PASS của bảng traceability bằng script — Spec

|  |  |
| --- | --- |
| Ticket | [124](../../../docs/supporting/plan/tasks/done/124-traceability-pass-check.md) |
| Linked docs | traceability.md §Ghi PASS; strategy.md §Tên test; gotcha git-policy.md / — |
| API contract | — |
| External status | — |

## 1. What the ticket does

Thêm `scripts/check-traceability.ts`: với mỗi ô Test có `PASS` trong `docs/canonical/testing/traceability.md`, file test được dẫn phải tồn tại và có `it`/`test` mang mã của dòng. Nối vào `npm run conventions:check` (job `lint` của CI chạy trên mọi PR, kể cả PR chỉ sửa docs), rồi sửa các ô PASS hiện đang vi phạm. Không đổi app, API hay schema.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Script: mỗi file test ô PASS dẫn phải tồn tại và có `it`/`test` tên bắt đầu bằng mã của dòng (mã con tính cho dòng cha); lỗi chỉ ra dòng, mã, file | local | — | `scripts/check-traceability.ts`, export hàm kiểm thuần để test | scripts | — |
| AC02 | Test cho script: ô hợp lệ, file không tồn tại, file không có test mang mã, dòng nhiều mã, ô có cả `PASS` và `Not assessed` | local | — | `scripts/check-traceability.spec.ts` (project `scripts`) | scripts | — |
| AC03 | Nối vào `npm run conventions:check` để PR đỏ khi vi phạm; `APP_SCRIPT` nếu cần | local | — | `package.json` `conventions:check` chạy thêm script; không thêm vào `APP_SCRIPT` (app, e2e không import) | package.json | — |
| AC04 | Sửa các ô PASS vi phạm: đổi tên test cho mang mã, hoặc đưa phần đó về `Not assessed`; script quyết định danh sách | local | — | Bản thử của script ra 8 tham chiếu (Q3); đổi tên test khi test kiểm đúng kịch bản, không thì `Not assessed` | traceability.md, test | — |
| AC05 | Script đỏ trên ô PASS sai luật, xanh trên bảng sau khi sửa; `conventions:check`, `test:scripts`, `lint`, `typecheck` đạt | local | — | Chạy các lệnh trên; test AC02 chứng minh phần đỏ | toàn repo | — |

To code: AC01–AC05. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| Không operation nào | Không | Không | — |

New errors to handle: không.

## 4. Screens / modules

Không có màn hình. Cách script đọc bảng:

- Dòng bảng = dòng bắt đầu `|` dưới header có cột `Mã` và `Test`. Mã của dòng = các mã trong cột `Mã`, tách bằng dấu phẩy.
- Bằng chứng PASS = mỗi nhóm `<đường dẫn test>[, <đường dẫn test>…] @ <sha>` trong ô có chữ `PASS`. Đường dẫn trong ghi chú `Not assessed (…)` không có `@`, nên không bị kiểm (AC02 ca hỗn hợp).
- Tên test = chuỗi đầu tiên truyền vào `it(`/`test(` (kể cả `.each`, `.concurrent`); template literal lấy phần trước `${`.
- Mã khớp khi tên bắt đầu bằng mã, ký tự kế tiếp không phải chữ số: `BR-CAT-26.4` khớp dòng `BR-CAT-26`, `BR-CAT-2` không khớp `BR-CAT-20`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Tên `'BR-CAT-20.3, 25.1: …'` có tính cho dòng BR-CAT-25 không | Chỉ mã đứng đầu; cả danh sách mã trước `:` (`25.1` = `BR-CAT-25.1`) | Cả danh sách trước `:`: repo đã viết tên nhiều mã như vậy, test kiểm cả hai luật | Cả danh sách mã trước ':'; '25.1' = BR-CAT-25.1 | user G1, 2026-12-21 | no |
| Q2 | AC03 | Nối vào đâu | `conventions:check` chạy thêm script; job CI riêng | `conventions:check`: job `lint` chạy trên mọi PR, ticket nêu cách này trước | conventions:check trong package.json | user G1, 2026-12-21 | no |
| Q3 | AC04 | Danh sách sửa | Theo kết quả script khi chạy trên bảng sau Q1 | Theo script; bản thử ra BR-CAT-22, 25, 29.1–29.4, BR-AUTH-10, 11 (8 tham chiếu, chưa áp Q1) | Theo kết quả script | default: ticket "script quyết định danh sách thật" | no |
| Q4 | AC04 | Đổi tên test hay về `Not assessed` | Đổi tên khi test kiểm đúng kịch bản của dòng; không thì `Not assessed` | Như ticket; đổi tên giữ nguyên assertion, quyết từng test ở phase code, ghi vào report | Đổi tên nếu test kiểm đúng kịch bản, không thì `Not assessed` | default: ticket §Phạm vi | no |
| Q5 | AC01 | Ô có `PASS` mà không có nhóm `<path> @ <sha>` nào | Báo lỗi; bỏ qua | Báo lỗi "PASS không có bằng chứng": luật Ghi PASS đòi đường dẫn và SHA; không kiểm SHA đúng hay sai | Báo lỗi PASS không có bằng chứng | user G1, 2026-12-21 | no |

New glossary terms: không.

## 6. Plan (lite mode only)

Mode: full; xem plan.

## 7. Source change history
