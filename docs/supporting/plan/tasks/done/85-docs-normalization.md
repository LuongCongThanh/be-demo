---
status: done
pr: #227
blocked-by: []
---

# Chuẩn hoá ADR và sửa tài liệu chính thống lệch với code

## Yêu cầu

**Blocked by:** —

**Cross-repo blocked by:** —

Khuôn ADR ở workspace#07; PR này làm theo khuôn đó, merge theo thứ tự nào cũng được.

**Nguồn:** rà soát tài liệu bốn repo ngày 07/12/2026. Ticket cùng đợt: workspace#07, cms#11, storefront#79.

### Vấn đề

ADR và tài liệu chính thống mô tả nhiều thứ như đã có trong khi code chưa làm hoặc làm khác:

| Tài liệu                                                                        | Nói                                                                            | Code                                                                                         |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| ADR 0003, `architecture/04-data-consistency.md`                                 | Giữ hàng bằng dòng `inventory_reservations`, bác bỏ bộ đếm `reserved_quantity` | `Inventory.reservedQuantity` (`prisma/schema/schema.prisma:235`); không có model reservation |
| ADR 0003/0007, `architecture/07-async-events-jobs.md`                           | Outbox như đã chốt                                                             | Chưa có bảng outbox, chưa có BullMQ (Ticket 35)                                              |
| ADR 0009, `04-data-consistency.md:71`, `modules/ordering.md`, `modules/cart.md` | Checkout khoá `carts` rồi đặt `CHECKED_OUT`                                    | `place-cod-order.service.ts:57` chỉ khoá quote; không chỗ nào đặt `CHECKED_OUT` (Ticket 87)  |
| ADR 0016, `testing/strategy.md`, `testing/traceability.md`                      | Luật thời gian đi qua `Clock`                                                  | Không có `Clock`; 52 lần gọi `new Date()`/`Date.now()` trong `src/modules` (Ticket 86)       |
| `testing/traceability.md:16`                                                    | BR-CAT-01 "Sản phẩm không Biến thể bị từ chối"                                 | ADR 0019 đã thay bằng luật Phương thức bán                                                   |
| `conventions/prisma-conventions.md:12-13`, `architecture/02-modules.md:31`      | Hai cách chia file Prisma khác nhau                                            | Thực tế `schema.prisma` + `enums.prisma` + `identity.prisma`                                 |

Ngoài ra:

- `02-modules.md:9` liệt kê thiếu module.
- `11-database.md` §7.1 thiếu khoảng 9 model và ghi sai kiểu tiền.
- `modules/cart.md` ghi sai path endpoint và ghi cookie thay vì header `X-Cart-Session`; ADR 0011 và 0005 cũng ghi cookie.
- `modules/ordering.md:87` vẫn ghi Ticket 26 đang chờ.
- Plan README ghi số Ticket sai.
- Một số tài liệu dùng trạng thái ngoài bộ cho phép.
- `canonical/`, `adr/`, `business/`, `testing/` không có README chỉ mục.
- ADR không có trạng thái, và heading mỗi ADR một kiểu.

### Cách làm

1. ADR 0001–0020: thêm frontmatter và đổi heading theo khuôn ADR trong `docs/agents/docs-structure.md` (workspace#07). Giữ nguyên lời văn quyết định. Đặt `implementation`:
   - `not-started`: 0016.
   - `partial`: 0003, 0007, 0009, 0019, 0020.
   - Các ADR còn lại xác minh từng cái trước khi ghi `done`.
     ADR nào khác `done` thì có `## Trạng thái triển khai` trỏ tới Ticket.
2. ADR 0003: ghi trong `## Trạng thái triển khai` rằng code đang dùng bộ đếm `reserved_quantity`, đúng phương án ADR đã bác bỏ. Giữ hay đổi quyết định là việc của người; Ticket này chỉ ghi lại sự lệch, không chọn.
3. ADR 0005 và 0011: ghi chú ngay tại câu "cookie" rằng Ticket 66 đã đổi sang header `X-Cart-Session`.
4. Đánh dấu "chưa triển khai" cho các mục reservation và outbox trong `04-data-consistency.md` và `07-async-events-jobs.md`.
5. Sửa các tài liệu trong bảng trên và các dòng ngoài bảng cho khớp code. Trước khi sửa từng file, kiểm thứ tự commit bằng git.
6. Thống nhất cách chia file Prisma theo cây file hiện tại, viết ở một chỗ (`prisma-conventions.md`); `02-modules.md` chỉ link tới đó.
7. Thêm README chỉ mục cho `canonical/adr/`, `canonical/business/`, `canonical/testing/`, `canonical/architecture/modules/`, mở đầu bằng dòng "**Tài liệu chính thống**: phải tuân theo khi code". Sửa số Ticket trong plan README.
8. Viết Ticket 86 và 87, trạng thái `todo`.

### Ngoài phạm vi

- Không sửa code. Lỗi checkout không khoá giỏ là Ticket 87.
- Không viết lại lời văn ADR ngoài các ghi chú nêu trên.

### Tiêu chí hoàn tất

- [x] Mọi ADR có frontmatter `status`, `date`, `implementation`, `superseded-by`, `supersedes` và heading đúng khuôn.
- [x] Các mục trong bảng "Vấn đề" khớp code, hoặc được ghi rõ là chưa triển khai và có Ticket theo dõi.
- [x] Link kiểm bằng script không hỏng; `npm run format:check` (hoặc lệnh format docs của repo) qua.
- [x] Ticket 86 và 87 có trong plan README; workspace Phase 0 có Work Item cho chúng (P0-CLK-BE, P0-CHK-BE-87, workspace#07).
