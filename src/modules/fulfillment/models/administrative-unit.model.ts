/** Đơn vị hành chính 2 cấp sau 07/2025 (BR-ORD-04). */
export interface AdministrativeUnit {
  code: string;
  name: string;
}

export interface Province extends AdministrativeUnit {
  isActive: boolean;
}

export interface Ward extends AdministrativeUnit {
  provinceCode: string;
  isActive: boolean;
}

const ADMINISTRATIVE_CODE = /^\d{1,5}$/;

/** Mã sai dạng chắc chắn không có trong danh mục; chặn trước khi hỏi DB (ký tự NUL làm Postgres báo lỗi). */
export function isAdministrativeCode(code: string): boolean {
  return ADMINISTRATIVE_CODE.test(code);
}

// Collation của DB khác nhau giữa các máy nên xếp ở đây.
const VIETNAMESE = new Intl.Collator('vi');

export function sortByVietnameseName(units: AdministrativeUnit[]): AdministrativeUnit[] {
  return [...units].sort((left, right) => VIETNAMESE.compare(left.name, right.name) || left.code.localeCompare(right.code));
}
