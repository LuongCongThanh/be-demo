# Prisma và partial index

- **Partial index có điều kiện enum không được dùng** — cause: Prisma gửi giá trị enum thành tham số `CAST($1::text AS "OrderStatus")`; phép ép này không immutable nên PostgreSQL không chứng minh được điều kiện của index.
  Fix: viết câu đó bằng `$queryRaw` với hằng trong SQL (`status = 'RETURNED_TO_SENDER'`), rồi kiểm bằng `EXPLAIN`. (33)
