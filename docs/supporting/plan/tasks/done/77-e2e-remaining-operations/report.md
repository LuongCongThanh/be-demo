# Report: 77 e2e happy path cho 4 operation còn thiếu

- Thêm 4 ca vào 3 spec có sẵn (xem `spec.md`); không đổi `src/`, không tìm thấy lỗi.
- `npm run e2e:contract-report`: "Chưa được gọi (0)", "Chỉ có status ≥ 400 (0)", 102/102 operation có happy path (trước: 98/102).
- `npm run test:e2e`: 40 file đạt, 1 file skip; 305 test đạt, 9 skip (các case có task follow-up 69–74, 76). `npm run lint`, `typecheck` đạt.
