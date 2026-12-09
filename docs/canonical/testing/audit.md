# Audit chất lượng test

> **Tài liệu chính thống**: phải tuân theo khi code.

Audit đánh giá bộ test có bắt được lỗi thật không, không dựa vào số test, coverage hay CI xanh. Chạy trước mỗi lần release lên `main`. Báo cáo lưu ở `docs/supporting/reports/<YYYY-MM-DD>-test-audit.md`.

## Rubric 15 tiêu chí

| #   | Tiêu chí             | Trọng số | Câu hỏi chính                                                                             |
| --- | -------------------- | -------: | ----------------------------------------------------------------------------------------- |
| 1   | Requirement coverage |       10 | Mỗi luật đã build có dòng và test trong traceability?                                     |
| 2   | Risk coverage        |       10 | Mọi luật P0 có test `PASS` ở đúng tầng đã chọn?                                           |
| 3   | Fault detection      |       12 | Mutation score; cố tình đưa lỗi vào thì test có fail?                                     |
| 4   | Assertion quality    |       10 | Kiểm trạng thái nghiệp vụ và tác động bị cấm, không chỉ `toBeDefined` hay status code?    |
| 5   | Test design          |        8 | Có biên, bảng quyết định, chuyển trạng thái, property-based khi phù hợp?                  |
| 6   | Architecture         |        6 | Tầng thấp nhất còn hiệu quả; không lặp mọi thứ ở mọi tầng?                                |
| 7   | Code coverage        |        4 | Đạt sàn ở [quality-gates.md](quality-gates.md#metric); vùng chưa phủ có phải vùng rủi ro? |
| 8   | Integration fidelity |        8 | Postgres thật; không mock Persistence Port; stub provider ký thật?                        |
| 9   | Reliability          |        7 | Độc lập, không `sleep`, thời gian qua `Clock`, không flaky?                               |
| 10  | Maintainability      |        5 | Tên theo mã luật, Given–When–Then, không phụ thuộc chi tiết implementation?               |
| 11  | Efficiency           |        5 | Không trùng vô ích; thời gian CI trong ngân sách?                                         |
| 12  | Non-functional       |        5 | Ownership, mass assignment, injection, rate limit, idempotency, log không lộ dữ liệu?     |
| 13  | Test data            |        3 | Seed tái tạo được, dữ liệu riêng mỗi test, không dữ liệu thật?                            |
| 14  | CI/CD gates          |        4 | Gate trong [quality-gates.md](quality-gates.md) chạy tự động, không bị bỏ qua?            |
| 15  | Production feedback  |        3 | Lỗi lọt có regression test? (N/A cho tới khi có production)                               |

**Chấm điểm**: mỗi tiêu chí 0–5 theo bằng chứng (0 chưa có, 1 tự phát, 2 cơ bản, 3 có quy ước, 4 có đo lường, 5 tối ưu). Điểm = 100 × Σ(trọng số × điểm / 5) / Σ(trọng số áp dụng). N/A cần lý do và được loại khỏi mẫu số. Thiếu bằng chứng ghi `Not assessed`, không coi là N/A, và báo điểm là tạm tính. Gate fail thì không release dù điểm cao.

## Quy trình

1. Đọc luật (`docs/canonical/business/`), [traceability.md](traceability.md), kiến trúc và ADR liên quan.
2. Lập inventory test theo module và tầng.
3. Đối chiếu traceability: luật nào thiếu test, test nào không trỏ tới luật, dòng `PASS` nào thiếu bằng chứng.
4. Đọc assertion, fake, dữ liệu; tìm test yếu, trùng, sai tầng, phụ thuộc implementation.
5. Chạy test trên DB `_test` hoặc CI ([strategy.md](strategy.md#chạy-ở-máy)); ghi đúng lệnh và kết quả.
6. Lấy coverage và mutation nếu có.
7. Chấm 15 tiêu chí, xét gate riêng.
8. Liệt kê phát hiện P0–P3 và đề xuất thêm, sửa, gộp, thay hoặc xoá test kèm lý do.

## Prompt cho agent

```text
Đóng vai kiến trúc sư chất lượng phần mềm cho Backend thương mại điện tử (NestJS, Prisma, PostgreSQL).
Đọc trước: docs/canonical/testing/ (strategy, traceability, quality-gates, audit, handbook-mapping);
docs/canonical/business/ (luật BR-*, vòng đời đơn T1–T14, ma trận quyền); GLOSSARY.md.
Nhiệm vụ: audit bộ test theo docs/canonical/testing/audit.md.
- Lập ma trận luật → kịch bản → test, đánh dấu thiếu, yếu, trùng, lỗi thời, dễ vỡ.
- Kiểm bất biến tiền, Tồn kho, phân quyền và chuyển trạng thái.
- Đánh giá assertion, fake (không mock thứ đang test, không mock Persistence Port trong
  integration), tầng test và độ ổn định.
- Chỉ chạy test trên DB có tên kết thúc bằng _test hoặc trong CI. Không dùng thanh toán thật,
  không dùng dữ liệu khách thật, không chạm DB dev.
- Ghi đúng lệnh đã chạy và kết quả; không bịa số liệu; không báo PASS cho test chưa chạy.
- Thiếu bằng chứng ghi Not assessed; N/A phải có lý do.
- Chấm 15 tiêu chí và báo gate riêng; điểm cao không che gate fail.
- Không sửa code hay test trong lúc audit. Không đề xuất thêm test chỉ để tăng coverage;
  không đề xuất xoá test khi chưa xét rủi ro nó bảo vệ.
Kết quả: docs/supporting/reports/<YYYY-MM-DD>-test-audit.md gồm tóm tắt, inventory, requirement và
risk coverage, kịch bản thiếu, assertion yếu, fake và mock, trùng lặp, độ ổn định, coverage và
mutation, CI, điểm, gate, phát hiện P0–P3, đề xuất và giới hạn của audit; mỗi phát hiện kèm đường dẫn file.
```

## Sau audit

Muốn sửa theo audit thì tách thành Ticket. Với mỗi lỗi tìm được: viết regression test fail trước, sửa, rồi chạy lại bộ test liên quan. Không nới assertion hoặc bỏ qua test fail để xanh.
