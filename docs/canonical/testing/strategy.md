# Chiến lược kiểm thử Backend

**Trạng thái:** Đã chốt cho MVP (2026-11-28), đối chiếu lại với code ngày 2026-12-10. Repo này tự sở hữu luật kiểm thử của mình ([ADR 0028](../adr/0028-standalone-repository.md)). Luật → kịch bản → tầng: [traceability.md](traceability.md). Gate và metric: [quality-gates.md](quality-gates.md).

## Nguyên tắc

1. **Yêu cầu bắt đầu từ luật có thật.** Mỗi kịch bản trỏ tới một `BR-*`, `T1`–`T14`, `US-*`, `CMP-*` hoặc một yêu cầu kiến trúc có nguồn. Kịch bản của handbook không khớp luật nào thì ghi N/A kèm lý do, hoặc khoảng trống cần BA ([handbook-mapping.md](handbook-mapping.md)). Không tự đặt ra yêu cầu.
2. **Thuật ngữ theo [GLOSSARY](../../../GLOSSARY.md)**, không theo handbook: Giữ hàng, Số lượng bán được, Hàng chờ xuất, Tính thử, Cờ cần xử lý, Đổi trả, Hoàn tiền, Hoàn hàng, Quản lý shop.
3. **Mức rủi ro theo nhóm luật** (P0–P2, chú giải ở [traceability.md](traceability.md)) quyết định tầng test và mức bắt buộc.
4. **Tầng thấp nhất còn phát hiện được lỗi.** Cùng một luật ở nhiều tầng chỉ hợp lệ khi mỗi tầng bắt một kiểu lỗi khác. Ví dụ BR-VCH-10: unit kiểm mọi biên của công thức; API kiểm Backend áp công thức và từ chối Voucher sai; đồng thời kiểm hết lượt khi hai đơn dùng cùng lúc.
5. **Không test cho đủ số.** Không test getter, DTO thuần, wiring framework, hay test chỉ để tăng coverage.
6. **Backend tự từ chối.** CMS và Storefront là client bên ngoài; chúng ẩn nút hay validate form không thay được việc Backend từ chối.

## Tầng test

| Tầng             | Vị trí và tên file                                                    | Phụ thuộc                                                                       | Dùng cho                                                                       |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Unit domain      | `src/modules/<m>/models/**/*.spec.ts`                                 | Không có                                                                        | Công thức tiền, làm tròn, phân bổ, điều kiện, chuyển trạng thái T1–T14         |
| Unit application | `src/modules/<m>/services/**/*.spec.ts`                               | Fake in-memory của Port (Persistence, `Clock`, `TransactionRunner`, Cổng ngoài) | Điều phối use case, mã lỗi nghiệp vụ, nhánh lỗi của Port                       |
| Unit khác        | `*.spec.ts` cạnh file nguồn                                           | Fake hoặc không có                                                              | Adapter trong `data/`, DTO, guard, tiện ích                                    |
| API              | `test/<admin\|storefront\|shared>/<m>/*.e2e-spec.ts`                  | App thật (`test/support/create-test-app.ts`), Postgres, Redis thật              | Status, mã lỗi, schema response, quyền, ownership, validation, tác động lên DB |
| Integration DB   | `test/system/*.e2e-spec.ts` hoặc cạnh API test của module             | Postgres thật                                                                   | Ràng buộc, transaction, rollback, khoá dòng, migration                         |
| Đồng thời        | `test/system/*-race.e2e-spec.ts`                                      | Postgres thật, nhiều request song song                                          | Hai người mua món cuối, lượt Voucher cuối, Kiểm kê, IPN lặp, job chạy chồng    |
| Contract         | CI `openapi:write` + `git diff --exit-code docs/openapi/openapi.json` | —                                                                               | Response thật khớp OpenAPI đã commit                                           |

Trong repo này `*.e2e-spec.ts` là **API test**: chạy app NestJS thật qua HTTP với DB thật. Integration DB cũng dùng đuôi `.e2e-spec.ts` và nằm trong `test/`, không đặt cạnh service, vì `npm test` chạy mọi `*.spec.ts` ngoài `scripts/` mà không có DB.

Mọi module theo kiến trúc phân lớp ([ADR 0015](../adr/0015-one-layered-architecture-for-every-module.md), tên thư mục theo [ADR 0024](../adr/0024-plain-names-for-module-layer-folders.md)) đặt unit test ở `models/` và `services/`, spec cạnh file nguồn; không viết thêm test bám vào cấu trúc cũ chỉ để rồi phải viết lại khi module đó được chuyển.

`create-test-app.ts` thay hai guard rate limit bằng stub; rate limit được test riêng, không stub, trong `test/shared/auth/auth-rate-limiting.e2e-spec.ts`.

## Thiết kế kịch bản

- **Biên**: mỗi ngưỡng kiểm dưới, bằng và trên. Ví dụ Ngưỡng miễn phí ship 500.000đ → 499.999 / 500.000 / 500.001; số lượng tối đa trong giỏ 10 → 10 / 11; hạn Đổi trả đủ 7 × 24 giờ → 1 giây trước và đúng mốc.
- **Bảng quyết định** cho điều kiện kết hợp: Voucher (hiệu lực × đơn tối thiểu × tổng lượt × lượt mỗi Người mua), quyền Quản lý shop/Admin theo hành động.
- **Chuyển trạng thái**: mọi dòng `T1`–`T14` có test chuyển hợp lệ, và có test xác nhận chuyển không có trong bảng bị từ chối.
- **Property-based** cho bất biến số học: phân bổ Voucher (`0 ≤ d_i ≤ L_i`, `Σ d_i = D`, BR-ORD-02), hoàn tiền lũy kế (BR-RET-07), Số lượng bán được không âm (BR-INV-02).
  - **Chưa triển khai**: repo chưa cài thư viện property-based (dự kiến `fast-check`) và chưa có Ticket.
- **Tiêm lỗi**: DB lỗi giữa tạo Order và Giữ hàng → không commit dở; Cổng ngoài timeout → không gọi lại mù quáng, chờ Đối soát; job chết giữa chừng → chạy lại không tạo tác động trùng.

## Quy ước

- **Không mock thứ đang test.** Unit application dùng fake in-memory implement đúng interface Port, không dùng `vi.fn()` hay `vi.mock` thay Port hoặc file adapter. Ngoại lệ có sẵn: spec trong `services/` chạy service cùng adapter thật trên Prisma client giả (vẫn là unit, không có DB; xem [module-architecture-conventions.md §2](../conventions/module-architecture-conventions.md#2-bộ-khung-thư-mục)). API và integration không mock Persistence Port, Prisma hay `TransactionRunner`; chỉ thay Cổng ngoài (VNPay, MoMo, GHN, mail, Google, lưu ảnh) bằng stub hoặc fake.
- **Stub provider ký chữ ký thật.** Stub VNPay, MoMo và GHN dùng chính hàm ký và kiểm chữ ký của adapter, với secret test, để test được IPN và webhook GHN sai chữ ký, lặp, sai số tiền, đến muộn, sai thứ tự (BR-PAY-02–05, `05-order-lifecycle` mục 4.1, 4.2). Sandbox thật chỉ dùng cho smoke thủ công trước release.
  - **Chưa triển khai**: chưa có stub. Hàm ký VNPay và MoMo đã có (`src/modules/payment/data/gateways/gateway-signature.ts` và file giao thức của từng Cổng); stub thuộc [Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md) (VNPay, MoMo). Tạo Vận đơn GHN dùng fake port `FakeGhnClient` (`src/modules/fulfillment/testing/fake-ghn-client.ts`, [Ticket 32](../../supporting/plan/tasks/done/32-ghn-fulfillment.md)); Đối soát dùng cùng fake port cho API tra cứu ([Ticket 128](../../supporting/plan/tasks/done/128-ghn-status-reconciliation.md)). GHN không ký callback: test webhook GHN gửi thẳng `POST /webhooks/ghn` với secret test trong header `x-ghn-webhook-secret` (`test/shared/fulfillment/ghn-webhook.e2e-spec.ts`: secret sai, thiếu trường, lưu một lần); tới sớm, mâu thuẫn, ngừng thử, webhook tới sau Đối soát ở `test/system/shipment-status.e2e-spec.ts`, `test/system/shipment-reconciliation.e2e-spec.ts`.
- **Thời gian qua `Clock` port** ([ADR 0016](../adr/0016-clock-port-for-time-based-rules.md)). Unit truyền `FakeClock` (`src/infrastructure/clock/testing/fake-clock.ts`) đặt giờ cố định và tua bằng `set`/`advance`; ranh giới kiểm ở 1 ms trước, đúng và sau mốc. Không `vi.useFakeTimers()` cho code đọc giờ nghiệp vụ, không `sleep` thời gian thật. API test dựng service bằng tay thì truyền `SystemClock`.
  - API test tua giờ qua HTTP bằng `createTestApp({ clock })` với một `FakeClock` riêng của spec (ví dụ `test/shared/auth/auth-time-limits.e2e-spec.ts`). Mốc so bằng `clock_timestamp()` trong SQL (Giữ hàng) và hạn JWT không theo đồng hồ giả: các mốc đó vẫn dựng bằng cách dời timestamp trong DB.
- **Test đồng thời** dùng request song song thật (`Promise.all` sau một barrier), không giả bằng hai lệnh tuần tự. Assertion kiểm kết quả cuối: đúng một bên thành công, Số lượng bán được không âm, không có Order hoặc Giữ hàng mồ côi. Các test hiện có: `test/system/*-race.e2e-spec.ts`; kịch bản đồng thời còn lại làm cùng Ticket của dòng traceability đó.
- **Email**: e2e đọc thư qua `test/support/mail-sink.ts`, không gửi thư thật. Test SMTP thật (`test/system/mail-smtp.e2e-spec.ts`) chỉ chạy khi đặt `RUN_REAL_SMTP_TESTS=1`.
- **Dữ liệu**: API test chạy tuần tự trên một DB (`fileParallelism: false`). Seed chỉ chứa dữ liệu dùng chung (size, màu, Kho, Admin). Mỗi test tự tạo Biến thể, Voucher, Tài khoản bằng factory trong `test/support/` với mã duy nhất; không dựa vào dữ liệu hay thứ tự của test khác; không dùng dữ liệu khách thật.

### Assertion

- Kiểm trạng thái nghiệp vụ cuối cùng (số Order, Tồn kho, Giữ hàng, lượt Voucher, Hoàn tiền), không chỉ status code.
- Kiểm cả **tác động bị cấm**: request bị từ chối thì Order, Payment, Giữ hàng, Hàng chờ xuất, lượt Voucher, lịch sử Tồn kho và Hoàn tiền không đổi (BR-ORD-09).
- Expected tính độc lập với code đang test: số viết tay trong test, không gọi lại hàm production.
- Không nới assertion, thêm retry, `skip` hay `only` để test xanh.

### Tên test

Test mới hoặc test được sửa bắt đầu bằng mã luật mà nó kiểm, ví dụ `it('T9: từ chối huỷ khi Vận đơn đang tạo')`, `it('BR-VCH-10: làm tròn xuống trước khi áp mức giảm tối đa')`. Mã phải đúng luật mà test kiểm, không mượn mã của luật gần giống; test của ô `PASS` trong traceability phải mang mã của dòng, `npm run conventions:check` kiểm việc này. Test cũ chưa theo quy ước được đổi tên khi có người sửa nó, không đổi hàng loạt.

Tìm test của một dòng traceability:

```bash
grep -rn --include='*.spec.ts' --include='*.e2e-spec.ts' "'BR-VCH-10" src test
```

Mẫu để chép khi viết API test mới: `test/admin/voucher/vouchers.e2e-spec.ts` (tạo app, đăng nhập theo loại Tài khoản, factory, tên test theo mã luật).

## Phi chức năng

- **Bảo mật**: kiểm thử âm tính (IDOR/ownership, mass assignment, upload, cookie flag, log không chứa dữ liệu cá nhân hay secret) là dòng P0 trong [traceability.md](traceability.md), làm ở tầng API như mọi luật khác.
- **Migration**: migration chỉ tiến, theo expand → migrate → contract ([08-operations](../architecture/08-operations.md)); không có rollback tự động. CI chạy `prisma migrate deploy` trên DB trống và kiểm schema khớp migration. Migration xoá hoặc đổi tên cột chỉ được merge khi code đang chạy đã không còn dùng cột đó.
- **Tải, diễn tập migration trên dữ liệu thật, backup/restore**: N/A cho tới khi có staging ([quality-gates.md](quality-gates.md#na-và-lý-do)).

## Lệnh và CI

| Lệnh                          | Chạy                                                                                     | CI                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| `npm test`                    | Unit của app: mọi `*.spec.ts` ngoài `scripts/`                                           | PR, qua `test:cov`                   |
| `npm run test:changed`        | Unit của app liên quan tới file đã đổi so với `origin/dev`, theo import                  | —                                    |
| `npm run test:scripts`        | Test của tooling (`scripts/**/*.spec.ts`)                                                | PR, job `agent-config`               |
| `npm run test:cov`            | Unit kèm coverage; đỏ khi dưới ngưỡng ở [quality-gates.md](quality-gates.md#metric)      | PR                                   |
| `npm run test:e2e`            | API, integration, đồng thời trên Postgres thật                                           | PR đụng test hoặc code               |
| `npm run e2e:contract-report` | Operation của contract chưa có e2e, hoặc chỉ có status ≥ 400; đọc file do `test:e2e` ghi | Như `test:e2e`, chặn bằng `--strict` |
| `npm run test:debug`          | Unit với Node inspector, không song song                                                 | —                                    |

Job `e2e-test` dùng service PostgreSQL (DB `be_demo_test`), đặt TimeZone của DB test là `Asia/Bangkok` (như máy dev, để phiên DB thiếu option UTC đỏ ngay trên CI), chạy `prisma migrate deploy`, kiểm drift schema/migration, `db:seed`, `test:e2e`, rồi in báo cáo operation vào step summary với `--strict`: còn operation chưa có happy path thì job đỏ. PR mà file thay đổi không ảnh hưởng tới app (chỉ docs, workflow khác hoặc tooling) qua job ngay, theo luật ở [git-flow.md mục 9](../../agents/git-flow.md). Push lên `dev`/`main` luôn chạy.

### Chạy ở máy

E2E dùng PostgreSQL cài trên máy với một DB riêng cho test, và Redis cho rate limit (Ticket 107): `docker compose up -d redis`. Test rate limit xoá key `rl:*` trước mỗi test (`test/support/rate-limit-keys.ts`); các spec khác thay guard bằng stub nên không ghi vào Redis. E2E ghi dữ liệu thẳng vào DB, nên `test/support/e2e-global-setup.ts` dừng ngay nếu thiếu hay sai biến môi trường bắt buộc của app (kiểm như `ConfigModule`: `.env` rồi `.env.test` đè lên; in tên biến), nếu tên DB trong `DATABASE_URL` không kết thúc bằng `_test`, hoặc nếu migration của DB lệch với `prisma/migrations` (in lệnh sửa: `bash scripts/test-db-sync.sh`, thêm `--reset` khi DB có migration checkout không có hoặc chạy lỗi).

1. Tạo DB test một lần: `createdb be_demo_test`.
2. Chép `.env.test.example` thành `.env.test` và điền giá trị. `vitest.config.e2e.ts` nạp `.env.test` trước `.env`, nên e2e không bao giờ dùng `DATABASE_URL` của DB dev. Biến bắt buộc: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET` (≥ 32 ký tự), `PII_HMAC_SECRET` (≥ 32 ký tự), `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`, `PRIVACY_POLICY_VERSION`. `GOOGLE_CLIENT_ID` do `vitest.config.e2e.ts` đặt sẵn.
3. Đưa schema và seed vào DB test (lặp lại khi có migration mới):

   ```bash
   bash scripts/test-db-sync.sh
   ```

   Script tự nạp `.env.test`, chỉ chạy trên DB `*_test`, rồi seed như CI.

4. Chạy `npm run test:e2e`, rồi `npm run e2e:contract-report`.

Chạy một file: `npx vitest run --config vitest.config.e2e.ts test/admin/voucher/vouchers.e2e-spec.ts` (e2e) hoặc `npx vitest run <path>` (unit). Lọc theo tên test: thêm `-t 'BR-VCH-10'`.

Fixture dùng chung nằm trong `test/support/`:

- `create-test-app.ts`: dựng app NestJS thật cho e2e.
- `test-accounts.ts`: Tài khoản theo loại `ADMIN`, `STAFF` (Quản lý shop), `CUSTOMER`.
- `create-test-user.ts`: tạo Tài khoản lẻ cho từng test.
- `catalog-fixtures.ts`: danh mục, size, màu, Sản phẩm `ACTIVE`, Biến thể, tồn kho.
- `voucher-fixtures.ts`: Voucher.
- `client-surface.ts`: header `X-Client-Surface` cho đăng nhập theo bề mặt.
- `mail-sink.ts`: hộp thư giả để đọc Link kích hoạt và link đặt lại mật khẩu.
- `fake-google-identity-verifier.ts`, `fake-image-storage.ts`: thay Google và kho ảnh.
- `contract-operation-recorder.ts`: ghi operation đã gọi, cho `e2e:contract-report`.
