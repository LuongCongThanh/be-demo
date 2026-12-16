# 120-default-category-tree-seed: Seed cây Danh mục mặc định — Spec

| | |
| --- | --- |
| Ticket | [120-default-category-tree-seed](../../../docs/supporting/plan/tasks/todo/120-default-category-tree-seed.md) |
| Linked docs | BR-CAT-30 (`docs/canonical/business/04-business-rules.md`, 4c0a33ba28fd); gap G1 của [Ticket 118](../118-category-tree-leaf-only/118-category-tree-leaf-only-gap.md) |
| API contract | — (không đổi) |
| External status | — |

## 1. What the ticket does

`npm run db:seed` tạo cây Danh mục mặc định gồm năm nhóm một cấp của BR-CAT-30: Bộ vest, Áo, Quần, Giày, Phụ kiện. Seed upsert theo slug, chạy lại không tạo trùng và không sửa Danh mục Admin đã tạo. Hôm nay seed tạo bốn Danh mục mẫu tiếng Anh (Shirts, Pants, Shoes, Accessories) kèm Sản phẩm mẫu; các Danh mục này không thuộc danh sách đã chốt. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Seed mặc định khớp danh sách nhóm đã xác nhận (Bộ vest, Áo, Quần, Giày, Phụ kiện, một cấp); không sinh nhánh tổ hợp | local | — | Danh sách năm nhóm gốc trong `prisma/seed-categories.ts`; Sản phẩm mẫu chuyển sang Áo, Quần, Giày, Phụ kiện | `prisma/` | — |
| AC02 | Chạy `db:seed` hai lần không đổi kết quả; upsert theo slug; không động vào Danh mục Admin đã tạo | local | — | Upsert theo slug với `update: {}`; slug theo `toSlug` của app | `prisma/` | — |
| AC03 | `npm run lint`, `typecheck`, `test` đạt | local | — | Chạy trong gate | toàn repo | — |

To code: AC01–AC03. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| — | không đổi | — | — |

New errors to handle: —.

## 4. Screens / modules

- Slug: `toSlug` (`src/common/utils/slug.util.ts`, `locale: 'vi'`): `bo-vest`, `ao`, `quan`, `giay`, `phu-kien`. Admin tạo trùng tên sau này nhận 409 như mọi slug trùng.
- `sortOrder` theo thứ tự BR-CAT-30 (0, 10, 20, 30, 40); `isVisible` mặc định `true`; bản dịch `en` tạo như seed hiện có (dịch qua luồng Category translation).
- DB đã seed bản cũ: Danh mục `shirts`, `pants`, `shoes`, `accessories` và Sản phẩm mẫu đã có giữ nguyên (seed không xoá, không sửa).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Danh sách nhóm | (a) danh sách riêng / (b) năm nhóm BR-CAT-30, một cấp | (b) | (b) năm nhóm BR-CAT-30, một cấp | user, 2026-12-17 | no |
| Q2 | AC01 | Bốn Danh mục mẫu tiếng Anh | thay bằng nhóm mặc định / giữ song song | Thay: Sản phẩm mẫu vào Áo, Quần, Giày, Phụ kiện; cây mặc định chỉ có nhóm đã chốt | Thay: Sản phẩm mẫu vào Áo, Quần, Giày, Phụ kiện | user, 2026-12-17 | no |
| Q3 | AC02 | DB đã có Danh mục mẫu cũ | xoá / giữ | Giữ: seed không xoá hay sửa dữ liệu có sẵn | Giữ dữ liệu có sẵn | user, 2026-12-17 | no |
| Q4 | AC02 | Chạy `db:seed` hai lần trên `be_demo_test` | chạy / chỉ unit test | Chạy (ghi DB test local) để chứng minh AC02 thật | Chạy hai lần trên be_demo_test | user, 2026-12-17 | no |
| Q5 | — | Nhánh | nhánh mới từ dev | `feature/120-default-category-tree-seed` | Nhánh mới từ dev | default: git-flow | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `prisma/seed-categories.ts` (mới), `prisma/seed.ts` | `DEFAULT_CATEGORIES` cặp tên/slug; `main` gọi `ensureDefaultCategories(tx)` (dữ liệu khởi tạo) rồi `seedCatalog` (demo) gắn Sản phẩm mẫu theo slug có kiểu | `prisma/seed-categories.spec.ts`: TC-CATSEED-001 seed tạo đúng năm nhóm gốc, đúng slug và thứ tự, không có Danh mục con; TC-CATSEED-004 slug khớp `toSlug` của app | — | — | — |
| AC02 | `prisma/seed-categories.ts` | Upsert theo slug, `update: {}` | `prisma/seed-categories.spec.ts`: TC-CATSEED-002 chạy hai lần cho cùng dữ liệu; TC-CATSEED-003 Danh mục Admin đã có cùng slug giữ nguyên tên và cha | — | — | — |
| AC03 | — | — | `step:lint`, `step:typecheck`, `step:tests` | — | — | — |

Test design: `.delivery/120-default-category-tree-seed/test-design.json`. Strings / locale keys: —. Loading / error / empty: —. Shared-environment writes: `npm run db:seed` hai lần trên `be_demo_test` local (Q4).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
