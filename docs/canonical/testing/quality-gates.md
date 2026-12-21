# Lịch chạy, gate và metric

> **Tài liệu chính thống**: phải tuân theo khi code.

Áp cho Backend. Luật → kịch bản → tầng: [traceability.md](traceability.md). Tầng test và lệnh: [strategy.md](strategy.md).

## Lịch chạy

| Giai đoạn | Chạy gì                                                                                                                                                                                                                                 | Ở đâu                      |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Local     | `pre-commit`: `git-policy:test`, oxlint và prettier trên file đã stage; `pre-push`: typecheck (bỏ qua khi chỉ đổi docs hoặc CI). Unit và e2e chạy tay khi cần                                                                           | Hook husky                 |
| PR        | Lint, typecheck, `test:cov` (có ngưỡng), `test:e2e` trên Postgres và Redis thật, contract diff, báo cáo e2e; chỉ chạy job mà file thay đổi có thể ảnh hưởng ([git-flow.md mục 9](../../agents/git-flow.md)). Push lên `dev` chạy đầy đủ | `.github/workflows/ci.yml` |
| Release   | Smoke thủ công với sandbox thật của VNPay, MoMo, GHN; xem kết quả CI của commit release                                                                                                                                                 | Thủ công                   |
| Nightly   | Mutation testing. **Chưa triển khai**: chưa có Stryker, config hay workflow nightly                                                                                                                                                     | —                          |

## Gate không bù được bằng điểm

Một gate fail thì không merge (PR) hoặc không release, dù điểm audit cao:

- [ ] Mọi luật P0 đã build có ít nhất một test `PASS` ở tầng đã chọn trong traceability (cách ghi `PASS`: [traceability.md](traceability.md#ghi-pass)).
- [ ] Không có lỗi đã biết, chưa xử lý, về tiền, Tồn kho, phân quyền hoặc mất dữ liệu.
- [ ] Test đồng thời của Tồn kho và Voucher `PASS` (hai người mua món cuối, hai đơn dùng lượt cuối).
- [ ] Idempotency `PASS`: đặt đơn hai lần, IPN lặp, Hoàn tiền xử lý lại.
- [ ] Không có test flaky chưa xử lý trong bộ P0.
- [ ] Không dùng `skip`, `only` hoặc retry để làm xanh CI; ngoại lệ phải có Ticket và hạn sửa.
- [ ] `docs/openapi/openapi.json` khớp code (job `openapi-contract`).
- [ ] Mọi operation của contract có e2e happy path (`e2e:contract-report --strict` trong job `e2e-test`).
- [ ] Bằng chứng có commit, lệnh và thời điểm chạy.

## Metric

| Metric                        | Ngưỡng                                                                                                               | Ghi chú                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Coverage unit                 | Ngưỡng riêng cho toàn `src/`, cho `models/` và cho `services/`, đặt ở `coverage.thresholds` trong `vitest.config.ts` | Sàn chống tụt, không phải mục tiêu; `test:cov` đỏ khi dưới sàn |
| Mutation score                | ≥ 75% trên phạm vi mutation                                                                                          | **Chưa triển khai**; không chặn PR khi có                      |
| Luật P0 đã build có test PASS | 100%                                                                                                                 | Đo từ traceability                                             |
| Luật P1 đã build có test PASS | Theo dõi, hướng tới 100%                                                                                             |                                                                |
| Flaky rate                    | < 1%, hướng tới 0                                                                                                    | Flaky = pass/fail khác nhau khi code và dữ liệu không đổi      |
| Thời gian CI của PR           | Theo dõi; cảnh báo khi một job vượt 15 phút                                                                          | Không bỏ test P0 để CI nhanh hơn                               |
| Lỗi lọt                       | Theo dõi                                                                                                             | Mỗi lỗi lọt có regression test khi khả thi                     |

Ngưỡng coverage chỉ ghi ở `vitest.config.ts`. Coverage chỉ đo unit test; controller, adapter và bootstrap được e2e phủ nên phần ngoài `models/` và `services/` có sàn thấp hơn. Chỉ tăng ngưỡng khi số thực tế đã vượt ổn định qua nhiều PR; không bao giờ hạ.

**Phạm vi mutation**, chỉ logic tiền và Tồn kho:

- Tính tiền Voucher, phân bổ Voucher về Dòng đơn hàng (BR-VCH-10, BR-ORD-02).
- Giá áp dụng và mức giảm của Giá khuyến mãi (BR-PRC-03, BR-PRC-04).
- Số lượng bán được, Giữ hàng, Hàng chờ xuất (BR-INV-02, BR-INV-05, BR-INV-10).
- Chuyển trạng thái Đơn hàng T1–T14.

Ví dụ mutant phải bị giết: `available >= quantity` đổi thành `available > quantity` → test đặt đúng bằng Số lượng bán được phải fail.

## N/A và lý do

Hạng mục không áp dụng cho repo này. Kịch bản N/A hoặc khoảng trống của handbook nằm ở [handbook-mapping.md](handbook-mapping.md).

| Hạng mục                                                 | Lý do                                                                                             | Bật lại khi                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------- |
| Load và stress test (k6)                                 | Chưa có môi trường staging; không chạy tải trên máy dev hay provider thật                         | Có staging                  |
| Diễn tập migration trên dữ liệu đại diện, backup/restore | Chưa có dữ liệu production                                                                        | Có staging hoặc production  |
| Chaos testing                                            | Một instance, chưa có hạ tầng phân tán                                                            | Chạy nhiều instance         |
| E2E full-stack qua giao diện CMS, Storefront             | CMS và Storefront là client bên ngoài repo này ([ADR 0028](../adr/0028-standalone-repository.md)) | —                           |
| Pact                                                     | OpenAPI đã commit và Contract Version bảo vệ hợp đồng với client                                  | Có client cần consumer test |
| Đa tiền tệ, đa Kho, marketplace, subscription            | Ngoài phạm vi MVP (BR-INV-01: một Kho; giá VND)                                                   | Phạm vi đổi                 |
