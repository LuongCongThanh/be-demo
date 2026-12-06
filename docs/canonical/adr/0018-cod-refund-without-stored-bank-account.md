---
status: accepted
date: 2026-11-29
implementation: not-started
supersedes: []
superseded-by: []
---

# Hoàn tiền COD bằng chuyển khoản không lưu số tài khoản ngân hàng

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Đổi trả đơn COD được hoàn bằng chuyển khoản ngân hàng, Staff làm ngoài hệ thống (BR-REF-04, ADR 0006). Hệ thống **không lưu số tài khoản ngân hàng** của Người mua. Khi ghi nhận "Đã hoàn tiền", Staff chỉ nhập mã giao dịch chuyển khoản và 4 số cuối tài khoản nhận. Ở MVP, việc ghi nhận không cần Admin duyệt; kiểm soát dựa vào lịch sử thao tác back-office ([02-actors-permissions.md](../business/02-actors-permissions.md) mục 4).

## Các phương án đã cân nhắc

- **Lưu số tài khoản đầy đủ trên Hoàn tiền**: dễ đối chiếu hơn, nhưng thêm một loại dữ liệu cá nhân nhạy cảm vào danh sách thu thập ([06-compliance.md](../business/06-compliance.md) mục 2.1), phải ẩn danh khi có Yêu cầu xoá dữ liệu, và mở đường cho Staff sửa số tài khoản để chuyển tiền sai người.
- **Admin duyệt mỗi Hoàn tiền COD**: tách người tạo và người duyệt, nhưng thêm một trạng thái và một bước chờ cho số lượng Đổi trả COD nhỏ ở MVP. Xem lại khi số lượng tăng hoặc khi có sự cố.

## Hệ quả

- Đối chiếu một khoản hoàn COD dựa vào mã giao dịch và sao kê ngân hàng của cửa hàng, không dựa vào hệ thống.
- Không cần thêm bước ẩn danh mới cho Yêu cầu xoá dữ liệu.

## Trạng thái triển khai

- Chưa có: bảng `refunds` và thao tác ghi nhận Hoàn tiền COD. Theo dõi: [Ticket 34](../../supporting/plan/tasks/todo/34-returns-refunds/spec.md).
