# Git policy (`scripts/git-policy.mjs`)

- **Pre-commit đỏ khi thêm `scripts/*.ts` mà app hoặc test dùng** — cause: `APP_SCRIPT` liệt kê từng script tính là code.
  Fix: thêm tên file vào regex `APP_SCRIPT`, rồi chạy `npm run test:scripts`. (80)
