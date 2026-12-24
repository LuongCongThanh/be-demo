# Danh mục đơn vị hành chính 2 cấp

`administrative-units.json` là danh mục tỉnh/thành và phường/xã theo sắp xếp từ 07/2025 (BR-ORD-04). Nguồn: [ThangLeQuoc/vietnamese-provinces-database](https://github.com/ThangLeQuoc/vietnamese-provinces-database), giấy phép MIT ([LICENSE](LICENSE)); phiên bản, commit và ngày lấy ghi ở đầu file. File chỉ giữ mã và tên đầy đủ; `import` viết hoa chữ đầu của tên khi nguồn ghi thường.

Danh mục vào DB bằng migration, không bằng `db:seed` ([prisma-conventions.md §5](../../docs/canonical/conventions/prisma-conventions.md#5-seed)).

## Cập nhật khi có nghị quyết mới

1. Tải `json/full_json_generated_data_vn_units.json` ở bản release mới của nguồn.
2. Chép vào file dữ liệu:

   ```bash
   npx tsx prisma/administrative-units/cli.ts import <file đã tải> <phiên bản> <commit> <YYYY-MM-DD>
   ```

3. Xem `git diff` và đối chiếu với nghị quyết. Số lượng đơn vị đổi thì sửa số trong `administrative-units-sql.spec.ts`.
4. Sinh migration mới; không sửa migration đã merge:

   ```bash
   npx tsx prisma/administrative-units/cli.ts migration <YYYYMMDDHHMMSS>_administrative_units_data_<phiên bản>
   ```

Migration cập nhật đơn vị theo mã, thêm đơn vị mới và đặt `is_active = false` cho đơn vị không còn trong danh mục. Không đơn vị nào bị xoá.
