# Git policy (`scripts/git-policy.mjs`)

- **Pre-commit đỏ khi thêm `scripts/*.ts` mà app hoặc test dùng** — cause: `APP_SCRIPT` liệt kê từng script tính là code.
  Fix: thêm tên file vào regex `APP_SCRIPT`, rồi chạy `npm run test:scripts`. (80)
- **commit-msg hoặc `pr-title` báo AI attribution dù không ghi công cụ nào** — cause: `AI_TOOL_NAME` khớp cả tên thư mục settings của agent.
  Fix: trong commit và tiêu đề PR viết "local settings file", không ghi tên thư mục. (73)
