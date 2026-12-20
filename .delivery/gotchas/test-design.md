# Test design (`check-test-design`)

be-demo tắt capability `e2e`, nên lớp `mocked-e2e` bị bỏ qua.

- **AC chỉ có e2e supertest bị báo thiếu lớp** — cause: `*.e2e-spec.ts` là lớp `service-contract`, thuộc cột Unit/component.
  Fix: ghi nó vào cột Unit/component với `layers: ["service-contract"]`. (79, 80)
- **Trait `business-rule` bị từ chối dù có e2e** — cause: trait đòi đúng lớp `unit`.
  Fix: thêm spec vitest cho luật (luật chỉ ở SQL: spec của hàm dựng SQL), hoặc bỏ trait khi project không tự cài luật. (122)
