# NestJS DTO

- **E2E khởi động lỗi `Class extends value undefined`** — cause: hai file DTO import lẫn nhau, nên một class còn `undefined` khi module nạp.
  Fix: để DTO response lồng nhau trong cùng một file. (83)
