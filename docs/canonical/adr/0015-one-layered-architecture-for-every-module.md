---
status: accepted
date: 2026-11-24
implementation: partial
supersedes: []
superseded-by: []
---

# Một kiến trúc nhiều tầng cho mọi module

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Mọi module trong `src/modules` dùng chung một kiến trúc Hexagonal, không có ngoại lệ cho module nhỏ. Domain thuần; service ở `application/` gọi Port; mọi truy cập DB đi qua Persistence Port với adapter Prisma ở `infrastructure/`. Thư mục bề mặt `admin/` (Back-office) và `storefront/` chỉ chứa phần giao tiếp HTTP: controllers, dto, mappers. Route dùng chung cho cả hai bề mặt (ví dụ `/auth/*`, một bộ API cho CMS và Storefront) đặt controller và DTO ở `presentation/` (`presentation/controllers/`, `presentation/dto/`), không nhét vào một bề mặt và không tạo thư mục bề mặt thứ ba ([ADR 0023](./0023-split-identity-into-auth-and-user-profile.md)). Thư mục chỉ tạo khi có file thật. Lý do: một bố cục duy nhất thì người và AI agent đều biết file nằm ở đâu ngay trong mọi module, và ranh giới tầng được chặn bằng lint thay vì phải xét từng module. Cái giá chấp nhận được là module CRUD nhỏ như `cart` sẽ nhiều file hơn.

Quyết định này thay thế quyết định "không sao chép cấu trúc Category sang module khác" (ticket 01 của map `feature-module-boundaries`) và hướng dẫn "CRUD đơn giản gọi Prisma thẳng từ service" (`docs/canonical/conventions/api-rules.md` R3).

## Các phương án đã cân nhắc

- **Hai mức** (gọi Prisma thẳng mặc định, chỉ module phức tạp dùng Hexagonal): khớp khuyến nghị của các nguồn tham chiếu và rẻ hơn. Bị loại vì mỗi module một kiểu làm cấu trúc khó đoán và phải duy trì tiêu chí phân mức.
- **Bộ khung Category v1.6 nguyên trạng** (mỗi thư mục bề mặt có `application/` riêng): bị loại vì đây là dạng lai không tham chiếu nào dùng, và gây nhân đôi `application/` và mapper.
- **Kiểu brocoders** (bỏ thư mục bề mặt) và **mỗi use case một file**: bị loại vì phải đổi Category nhiều và đưa vào quy ước mới.

Khảo sát chi tiết: `docs/supporting/archive/initiatives/src-wide-architecture-standard/research/10-nestjs-reference-architectures.md` (đã xoá khỏi cây, xem bằng `git show 1d7aa41:<path>`; chỉ mục ở [archive](../../supporting/archive/README.md)).

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- Đã có: mọi module trong `src/modules` theo kiến trúc chung (Ticket 41–49).
- Tên thư mục lớp theo [ADR 0024](./0024-plain-names-for-module-layer-folders.md) ở mọi module ([Ticket 119](../../supporting/plan/tasks/done/119-migrate-all-modules-to-plain-layout.md)).
- Còn hai ngoại lệ: `catalog/product/services/product.service.ts` import DTO của `storefront/`, và `AuditLogService` còn chữ ký cũ `record(tx, entry)`. [Ticket 56](../../supporting/plan/tasks/wontfix/56-application-boundary-cleanup.md) dọn hai chỗ này; Ticket đã hoãn tới sau go-live.
