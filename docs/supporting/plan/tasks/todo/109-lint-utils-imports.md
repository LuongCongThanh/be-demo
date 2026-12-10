---
status: todo
pr:
blocked-by: []
---

# Lint chặn `utils/` của module import cửa HTTP hoặc lớp `data/`

## Yêu cầu

**Blocked by:** —

**Nguồn:** [ADR 0029](../../../../canonical/adr/0029-module-helper-files-grouped-by-kind.md), luật 4.

### Vấn đề

ADR 0029 cho mỗi module một thư mục `utils/` ở gốc, dùng chung cho `api/` và `services/`. Luật 4 cấm file trong `utils/` import `api/`, `admin/`, `storefront/`, `data/` của chính module, để util không kéo cửa HTTP hay adapter vào use case. `scripts/generate-oxlint-boundaries.ts` chưa có luật này, nên hiện chỉ review mới bắt được.

### Phạm vi

- Thêm luật vào `scripts/generate-oxlint-boundaries.ts`, sinh lại `oxlint.json`.
- Không đổi các luật biên hiện có.

### Tiêu chí hoàn tất

- [ ] Một file `src/modules/<m>/utils/*.ts` import `#src/modules/<m>/api/...`, `admin/`, `storefront/` hoặc `data/` thì `npm run lint` báo lỗi.
- [ ] `utils/` import `models/`, `services/contracts/` và hạ tầng dùng chung vẫn đạt.
- [ ] `npm run lint:boundaries:check` và `npm run lint` đạt trên `dev`.
- [ ] ADR 0029 mục Trạng thái triển khai bỏ dòng "Lint chưa kiểm luật 4".
