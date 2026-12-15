---
status: accepted
date: 2026-12-10
implementation: done
supersedes: [0024]
superseded-by: []
---

# File phụ trợ trong module được gom theo loại file: `utils/` ở gốc module, các loại khác trong thư mục số nhiều của lớp dùng chúng

## Bối cảnh

[ADR 0024](./0024-plain-names-for-module-layer-folders.md) đặt file phụ trợ cạnh nơi dùng: helper cookie trong `api/controllers/`, decorator `X-Client-Surface` trong `api/controllers/`, `require-consent.util.ts` và `send-best-effort.util.ts` ở gốc `services/` (luật 4). Khi đọc cây `auth`, chủ dự án muốn nhìn tên thư mục là biết loại file: util nằm chung một chỗ, decorator có thư mục riêng, không lẫn với controller hay service.

Luật 2 của ADR 0024 chỉ cho sáu thư mục ở gốc module (`api/`, `admin/`, `storefront/`, `services/`, `models/`, `data/`), nên không có chỗ cho một thư mục util dùng chung.

## Quyết định

Thay luật 2 và một phần luật 4 của ADR 0024:

1. Gốc module có thêm `utils/`: mọi hàm hoặc class phụ trợ đuôi `*.util.ts` của module, dù `api/` hay `services/` dùng. Chỉ một thư mục `utils/` cho mỗi module (hoặc feature của `catalog`); không tạo `api/utils/` hay `services/utils/`.
2. File phụ trợ loại khác nằm trong thư mục số nhiều đặt theo đuôi file, bên trong lớp dùng chúng: `*.decorator.ts` vào `decorators/`, `*.mapper.ts` vào `mappers/`, `*.guard.ts` và strategy vào `guards/`. Ví dụ `api/decorators/`, `admin/mappers/`.
3. Thư mục theo loại được tạo ngay khi có file đầu tiên của loại đó, không chờ đủ 2 file.
4. `utils/` không import `api/`, `admin/`, `storefront/` hay `data/` của chính module; được import `models/`, `services/contracts/` và hạ tầng dùng chung. Module khác vẫn không import được `utils/` (luật 5 của lint ranh giới).

Các luật khác của ADR 0024 giữ nguyên.

## Các phương án đã cân nhắc

- Giữ ADR 0024 (util cạnh nơi dùng): ít thư mục, nhưng util nằm rải ở `api/controllers/` và gốc `services/`, không nhìn tên thư mục mà biết loại file.
- `utils/` trong từng lớp (`api/utils/`, `services/utils/`): giữ util HTTP tách khỏi util của use case, nhưng chủ dự án muốn util của module chỉ ở một chỗ.
- Thư mục theo loại ở gốc module cho mọi loại (`decorators/`, `mappers/` ở gốc): decorator và mapper chỉ cửa HTTP dùng, đặt ở gốc làm mất dấu lớp mà chúng thuộc về.

## Hệ quả

- `utils/` chứa cả util của cửa HTTP (ví dụ cookie refresh token, dùng `express`) lẫn util của use case (ví dụ cổng đồng ý). Người đọc phân biệt bằng nội dung file, không bằng thư mục.
- Luật 4 trong mục Quyết định chưa có lint kiểm; vi phạm chỉ bắt được khi review.
- Ban đầu module dời file khi có Ticket chạm vào. Ngày 2026-12-14 chủ dự án đổi thành dời hết cùng lúc với việc đổi tên thư mục ([Ticket 119](../../supporting/plan/tasks/done/119-migrate-all-modules-to-plain-layout.md)).

## Trạng thái triển khai

- `auth`: xong (`utils/`, `api/decorators/`).
- Mọi module khác: xong trong [Ticket 119](../../supporting/plan/tasks/done/119-migrate-all-modules-to-plain-layout.md) (`cart/storefront/decorators/`, `catalog/product-option/admin/decorators/`, `catalog/product/api/mappers/`). Chưa module nào khác có `*.util.ts`.
- Lint chưa kiểm luật 4: theo dõi ở [Ticket 57 (gộp 109)](../../supporting/plan/tasks/todo/57-lint-module-boundary-rules.md).
