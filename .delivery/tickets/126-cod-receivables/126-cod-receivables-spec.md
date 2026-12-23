# 126-cod-receivables: Ghi Khoản thu COD khi đặt đơn và huỷ khi huỷ đơn — Spec

|  |  |
| --- | --- |
| Ticket | [126](../../../docs/supporting/plan/tasks/done/126-cod-receivables.md) |
| Linked docs | map COD quyết định 15, 19, 20; `modules/payments.md` §1–3; `11-database.md` §4.7, §7; `modules/ordering.md` §2; business/05 T2, T7, T9, T11 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Module `payment` sở hữu bảng `cod_collections`: mỗi đơn COD một Khoản thu COD, số tiền bằng Tổng tiền đơn. `checkout` tạo khoản thu `PENDING` trong transaction đặt đơn COD (T2) và huỷ nó trong transaction huỷ đơn COD của Khách hàng và Staff (T7, T9). `markCodCollected` có sẵn cho Ticket 32 (T11). Migration backfill đơn COD có sẵn. Không đổi API. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `cod_collections` thuộc module `payment`: `order_id` UK, `amount` = Tổng tiền đơn, `status` `pending`/`collected`/`cancelled`, `collected_at` | local | — | model, enum, migration, CHECK (Q2–Q4) | prisma | — |
| AC02 | `payments.createCodReceivable(order)` gọi trong transaction đặt đơn COD (T2), tạo dòng `pending` | local | — | `PaymentService` + `PlaceCodOrderService` | checkout, payment | — |
| AC03 | `payments.cancelCodReceivable(orderId)` trong transaction huỷ đơn COD của Khách hàng và Staff (T7, T9), chuyển `cancelled` đúng một lần, kể cả khi huỷ đồng thời | local | — | `PaymentService` + `BuyerOrdersService`, `StaffOrderTransitionsService` (Q6, Q7) | checkout, payment | — |
| AC04 | `payments.markCodCollected(orderId)` có trong interface public và test riêng; caller ở T11 thuộc Ticket 32 | local | — | hàm `PaymentService`, chưa có caller (Q8) | payment | — |
| AC05 | Backfill đơn COD đang có trong cùng migration: chưa ở trạng thái cuối → `pending`, `CANCELLED` → `cancelled`; kiểm kê số đơn trước và sau, ghi vào `## Kết quả` | local | — | SQL backfill + tự kiểm số dòng; kiểm kê DB dev (Q5, Q10) | prisma | — |
| AC06 | `checkout` gọi `payment` qua interface public, giữ chiều `checkout → payment` | local | — | `CheckoutModule` import `PaymentModule`; `payment` không import `checkout` | checkout | — |
| AC07 | Kiểm thử: đặt đơn tạo `pending` đúng tiền, huỷ chuyển `cancelled`, huỷ đồng thời đổi một lần, rollback đặt đơn không để lại khoản thu, backfill đúng | local | — | phần riêng của AC07: rollback; các kịch bản khác thuộc AC02, AC03, AC05 | test | — |
| AC08 | Cập nhật `11-database.md` (bỏ `cod_collections` khỏi danh sách chưa có), `modules/ordering.md`, `modules/payments.md` theo code | local | — | tài liệu canonical, GLOSSARY (Q9) | docs | — |
| AC09 | OpenAPI không đổi; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt | local | — | gate verify | — | — |

To code: AC01–AC09. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /checkout/orders/COD` | changed (nội bộ) | không đổi; thêm khoản thu trong cùng transaction | AC02 |
| `POST /orders/:code/cancel`, `POST /admin/orders/:id/cancel` (không có route huỷ hàng loạt) | changed (nội bộ) | không đổi; huỷ khoản thu trong cùng transaction | AC03 |

New errors to handle: không có lỗi HTTP mới. Đơn COD không có khoản thu khi huỷ → lỗi 500, rollback (Q7).

## 4. Screens / modules

- `payment`: model `CodCollection`, port + adapter Prisma, ba hàm mới trên `PaymentService` (class public duy nhất).
- `checkout`: `CheckoutModule` import `PaymentModule`; đặt đơn COD gọi tạo, huỷ T7/T9 gọi huỷ, sau khi khoá đơn và đổi trạng thái có điều kiện.
- Prisma: bảng, enum `CodCollectionStatus`, migration có backfill. Test e2e xoá `cod_collections` trước khi xoá đơn (FK RESTRICT).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01, AC03, AC04 | Viết hoa giá trị enum trạng thái | A `PENDING`/`COLLECTED`/`CANCELLED`; B chữ thường như 11-database | A: như `PaymentStatus` đã có trong code | A | default: sibling (`PaymentStatus`, migration 20261129120000) | no |
| Q2 | AC01 | Cột ngoài năm cột của bảng mục tiêu | A thêm `created_at`, `updated_at`; B chỉ năm cột | A: "Mọi bảng ghi có `created_at`, `updated_at`" | A | 11-database §3.1 | no |
| Q3 | AC01 | CHECK cho số tiền và `collected_at` | A `amount >= 0`, `collected_at` có khi và chỉ khi `COLLECTED`; B không CHECK | A: tiền có CHECK; `>= 0` để backfill đơn cũ không lỗi | A | 11-database §3.1; default: sibling (`payments_amount_*_ck`) | no |
| Q4 | AC01 | `onDelete` của FK `order_id` | — | RESTRICT như bảng mục tiêu; test e2e xoá khoản thu trước khi xoá đơn | như đề xuất | 11-database §4.7 | no |
| Q5 | AC05 | Backfill đơn COD `SHIPPING`, `DELIVERED`, `COMPLETED`, `RETURNED_TO_SENDER` | A theo chữ ticket: chưa cuối → `PENDING`, hai trạng thái cuối kia không có dòng; B suy `COLLECTED` | A: chưa code nào đưa đơn COD qua `PACKING`; T11, T12 là của Ticket 32 | A | ticket Phạm vi; default: newer source wins | no |
| Q6 | AC03 | Cách bảo đảm huỷ "đúng một lần" khi đồng thời | — | checkout khoá dòng đơn và đổi trạng thái có điều kiện; payment `UPDATE … WHERE status = PENDING` | như đề xuất | modules/ordering.md §2; default: sibling (`releaseReservations`, Ticket 88) | no |
| Q7 | AC03, AC04 | Kết quả khi khoản thu không ở `PENDING` | — | Đổi được → `true`; đã ở trạng thái đích → `false`; trạng thái kia → 409; không có dòng → lỗi 500, rollback | như đề xuất | default: sibling (Ticket 88 Q8: báo kết quả, không ném lỗi khi thua) | no |
| Q8 | AC04 | Giờ ghi `collected_at` | — | `Clock.now()` lúc gọi; Ticket 32 đổi nếu cần giờ GHN báo | như đề xuất | ADR 0016 | no |
| Q9 | AC08 | "Khoản thu COD" chưa có trong GLOSSARY | A thêm mục; B không | A: ticket dùng như thuật ngữ nghiệp vụ | A | default: domain-modeling (thuật ngữ mới → glossary) | no |
| Q10 | AC05 | Kiểm kê trước và sau chạy trên DB nào | A DB dev ở máy (áp migration, cần duyệt) + DB test; B chỉ DB test | A: chỉ DB dev có dữ liệu thật để kiểm kê; migration tự kiểm số dòng | A: áp migration cod_collections lên DB dev nestjs_demo (migrate deploy, không seed/reset), đếm trước/sau bằng lệnh chỉ đọc; cộng test backfill trên DB test | user 2026-12-23 (G1) | no |
| Q11 | AC09 | Điểm dừng giao hàng | — | `pr`: tạo PR và theo CI tới khi sẵn sàng merge | như đề xuất | user, 2026-12-23 (giao đầy đủ); SKILL.md Delivery target | no |
| Q12 | AC02 | Vị trí gọi trong transaction đặt đơn | — | Sau `recordUsage`, trước `idempotency.complete`, theo thứ tự tác động T2 | như đề xuất | modules/ordering.md §2 | no |
| Q13 | AC01, AC09 | DB test `nestjs_demo_test` dùng chung với worktree 125: migration bên này làm `migrate-drift` bên kia đỏ | A DB test riêng `nestjs_demo_126_test` (`.env.test` của worktree); B dùng chung, drift ở máy đỏ tới khi merge | A: hai Ticket cùng thêm migration; `migrate-drift` so DB test với schema của nhánh | Dùng chung nestjs_demo_test qua khoá testdb-lock: mỗi lượt reset DB test về migration của worktree giữ khoá rồi mới chạy, nên drift mỗi nhánh đúng; không tạo DB riêng | user 2026-12-23 (chạy e2e lần lượt + đồng ý reset DB test) | no |

New glossary terms: Khoản thu COD (`CodCollection`).

## 7. Source change history

—
