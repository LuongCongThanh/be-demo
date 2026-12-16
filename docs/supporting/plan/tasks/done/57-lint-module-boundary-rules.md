---
status: done
pr: #290
blocked-by: []
---

# Lint chặn truy cập `users` ngoài `auth`/`user-profile` và `utils/` import cửa HTTP hoặc `data/`

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 109 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 57 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**What to build:** Một luật lint hoặc test làm fail khi code ngoài `src/modules/auth` và `src/modules/user-profile` chạm bảng `users`.

**Blocked by:** —

**Quyết định:** [ADR 0023](../../../../canonical/adr/0023-split-identity-into-auth-and-user-profile.md) (2026-12-08) đã chốt việc sở hữu: `auth` và `user-profile` chia bảng `users` theo cột, và module khác lấy dữ liệu Tài khoản qua `AuthService`. Quyết định cũ của ticket này ("module `identity` sở hữu `users`") đã bị ADR 0023 thay, nên ticket không viết ADR mới. ADR 0023 ghi ranh giới cột hiện chỉ giữ bằng review cho tới khi ticket này có luật lint (mục Hệ quả).

**Nguồn:** follow-up mở khi hoàn tất task 49 (2026-11-30). Làm sớm vì task 30 (tra cứu đơn của Khách hàng) và 53 thêm nơi đọc Tài khoản mới.

### Phạm vi

- [x] Luật lint hoặc test: code ngoài `src/modules/auth` và `src/modules/user-profile` gọi Prisma `user` (`tx.user`, `prisma.user`) hoặc SQL thô trên `users` thì fail. Ngoại lệ duy nhất: `prisma/seed.ts`. Có test chứng minh luật bắt được một vi phạm.
- [x] Ranh giới theo cột giữa `auth` và `user-profile` (ADR 0023) vẫn giữ bằng review: lint không phân biệt được cột. Ghi rõ giới hạn này trong comment của luật và trong `## Kết quả`.
- [x] Không chuyển code; hành vi và Swagger không đổi.

### Ngoài phạm vi

- Lint theo cột trong `users`.
- `customer_addresses`: ADR 0023 đã giao cho `user-profile`; ticket này không xử lý.

### Phần gộp từ Ticket 109: Lint chặn `utils/` của module import cửa HTTP hoặc lớp `data/`

**Blocked by:** —

**Nguồn:** [ADR 0029](../../../../canonical/adr/0029-module-helper-files-grouped-by-kind.md), luật 4.

#### Vấn đề

ADR 0029 cho mỗi module một thư mục `utils/` ở gốc, dùng chung cho `api/` và `services/`. Luật 4 cấm file trong `utils/` import `api/`, `admin/`, `storefront/`, `data/` của chính module, để util không kéo cửa HTTP hay adapter vào use case. `scripts/generate-oxlint-boundaries.ts` chưa có luật này, nên hiện chỉ review mới bắt được.

#### Phạm vi

- Thêm luật vào `scripts/generate-oxlint-boundaries.ts`, sinh lại `oxlint.json`.
- Không đổi các luật biên hiện có.

#### Tiêu chí hoàn tất

- [x] Một file `src/modules/<m>/utils/*.ts` import `#src/modules/<m>/api/...`, `admin/`, `storefront/` hoặc `data/` thì `npm run lint` báo lỗi.
- [x] `utils/` import `models/`, `services/contracts/` và hạ tầng dùng chung vẫn đạt.
- [x] `npm run lint:boundaries:check` và `npm run lint` đạt trên `dev`.
- [x] ADR 0029 mục Trạng thái triển khai bỏ dòng "Lint chưa kiểm luật 4".

## Kết quả

PR #290. Hai luật mới, cả hai có test cho ca bị chặn và ca được phép. Repo hôm nay không vi phạm; `src/`, hành vi và OpenAPI không đổi.

- **R17** (`scripts/check-conventions.ts`, chạy bằng `npm run conventions:check` trong CI): code `.ts` trong `src/` và `prisma/` gọi delegate `user` của Prisma (`.user`, `?.user`, `['user']`) hoặc SQL thô trên `users` (`FROM`/`JOIN`/`UPDATE`/`INTO`/`TABLE`/`TRUNCATE`, kể cả `"public"."users"`) ngoài `src/modules/auth` và `src/modules/user-profile` thì báo lỗi kèm file:dòng. Miễn `prisma/seed.ts`, `prisma/seed-admin.ts` (helper của seed, chủ dự án duyệt 2026-12-16), file `*.spec.ts`, `src/generated/`; comment không tính. Test: `scripts/check-conventions.spec.ts` TC-BOUND-001..004, 009.
- **Giới hạn (giữ bằng review):** R17 không phân biệt cột, nên ranh giới cột giữa `auth` và `user-profile` của ADR 0023 vẫn chỉ review mới bắt. R17 cũng không bắt truy cập qua quan hệ Prisma (`include: { user }`, `connect`, ghi lồng qua model khác) hay delegate đã destructure (`const { user } = tx`).
- **Luật 8** (`scripts/generate-oxlint-boundaries.ts`, `oxlint.json` sinh lại): `utils/` của module, hoặc của feature `catalog`, import `api/`, `admin/`, `storefront/`, `data/` của chính scope thì `npm run lint` báo lỗi; `utils/` vẫn chịu luật 5, 6 và cấm import tương đối. Lint chỉ cấm bốn thư mục này, lỏng hơn ADR 0029 (ADR chỉ cho `models/`, `services/contracts/`). Test: `scripts/oxlint-boundaries/boundaries.spec.ts` TC-BOUND-005..007.
- Tài liệu: ADR 0023, ADR 0029 (bỏ dòng "Lint chưa kiểm luật 4"), `architecture/modules/auth.md`, §9 `module-architecture-conventions.md`.
- Kiểm tra ngày 2026-12-16: `npm run lint`, `lint:boundaries:check`, `conventions:check`, `typecheck` đạt; 87/87 test của hai file spec.
- Ghi chép giao Ticket: `.delivery/57-lint-module-boundary-rules/`, `.delivery/tickets/57-lint-module-boundary-rules/`.
