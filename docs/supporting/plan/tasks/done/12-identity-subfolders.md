---
status: done
pr: #77
blocked-by: [08-identity-use-case-services]
labels: [ready-for-agent]
---

# Spec 12: `identity/` theo layout phẳng — `auth/` + `internal-account/`

## Yêu cầu

Branch: `chore/identity-subfolders` · Slice 0 của tái cấu trúc ba repo (spec cha nằm ở workspace, ngoài repo).

### Problem Statement

`modules/identity/` vẫn chia theo vai trò file (`controllers/ services/ dto/ guards/ strategies/`), trái với layout đã chốt ở `docs/canonical/architecture/02-modules.md` và `coding-style-conventions.md §2` (#73): file nhóm theo thực thể, một thư mục `dto/` cho mỗi nhóm. `staff.service.ts` và `internal-account.service.ts` là hai service cho cùng một khái niệm Tài khoản nội bộ.

### Solution

Thuần di chuyển + gộp, không đổi hành vi:

- `identity/auth/`: `auth.controller.ts`, `me.controller.ts`, các service use case sinh ra từ task 08, `token.service.ts`, `password.service.ts`, `jwt.strategy.ts`, `email-throttler.guard.ts`, `dto/` (← `dto/auth/*`).
- `identity/internal-account/`: `admin-staff.controller.ts`, `internal-account.service.ts` (gộp `staff.service.ts`, giữ bất biến "luôn còn ≥ 1 Admin active"), `dto/` (← `dto/staff/*`).
- `identity.module.ts` giữ ở gốc module, `exports` không đổi (ngoài việc bỏ `StaffService` nếu nó chỉ còn là alias).
- Xoá các thư mục cũ rỗng `controllers/ services/ dto/ guards/ strategies/`.
- `identity/access/` **không** thuộc task này (slice A).

### Acceptance criteria

- Route, Swagger và response không đổi: diff `jq -S` của Swagger trước/sau rỗng (như task 06, 07).
- `typecheck`, `lint`, `build` pass. Test cũ chỉ được sửa đường dẫn import / gộp file spec theo service, không sửa assertion; không viết test mới (test viết ở Phase 7).
- Không còn import tới đường dẫn cũ (`grep -r "identity/(controllers|services|dto|guards|strategies)" src test` rỗng).

## Kết quả

### Report 12: `identity/` theo layout phẳng (`report.md`)

Trạng thái: **done**, PR #77.

#### Bố cục hiện hành

PR #97 chủ ý supersede cách đặt file phẳng của ticket này: `auth/` và `internal-account/` tiếp tục là nhóm entity, bên trong chia `controllers/`, `services/`, `dto/` theo audience/use case. Spec và kết quả PR #77 bên dưới ghi lại trạng thái khi ticket được hoàn thành; cấu trúc mới là quyết định tiếp nối, không phải thay đổi hồi tố acceptance criteria cũ.

#### Đã làm

- `identity/` → `auth/` và `internal-account/`: controller, service, dto, spec nằm cạnh nhau; `controllers/ services/ dto/ guards/ strategies/` cũ đã xoá.
- `auth/`: `auth.controller`, `me.controller`, bốn service use case của task 08 (+ `send-best-effort`), `token.service`, `password.service`, `jwt.strategy`, `email-throttler.guard`, `dto/`.
- `internal-account/`: `admin-staff.controller`, `internal-account.service`, `dto/`.
- `staff.service.ts` gộp vào `internal-account.service.ts`; `staff.service.spec.ts` gộp vào `internal-account.service.spec.ts` (một `describe` riêng, assertion giữ nguyên). `StaffService` bỏ khỏi `providers`; `exports` không đổi.

#### Kết quả

`typecheck`, `lint`, `build` xanh; unit 240/240; Swagger `jq -S` diff trước/sau rỗng; grep đường dẫn cũ trong `src` và `test`: 0 kết quả. E2E không chạy (không có DB local).

#### Quyết định lệch ticket

- Hàm của Staff trong service gộp đổi tên có hậu tố `Staff` (`createStaff`, `findAllStaff`, `renameStaff`, `disableStaff`, `enableStaff`) vì `create` của Staff trùng `create(input)` đã có của Tài khoản nội bộ. Spec chỉ đổi tên hàm được gọi; `createStaff` vẫn gọi `create` (spec dùng `vi.spyOn`).
- Bất biến "luôn còn ≥ 1 Admin active" giữ nguyên: mọi hàm `*Staff` lọc `role: STAFF`, không có đường nào vô hiệu hoá Admin.
- Giữ nguyên tên class controller (operationId Swagger, CMS generated types). Branch `chore/identity-subfolders` vì hook pre-push chưa cho `refactor/`.
