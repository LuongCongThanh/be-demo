/** Kích cỡ dùng chung cho Biến thể (BR-CAT-11). Ẩn thay vì xoá. */
export interface Size {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  isHidden: boolean;
}

/** Màu dùng chung; `hex` viết hoa. */
export interface Color {
  id: string;
  code: string;
  name: string;
  hex: string;
  isHidden: boolean;
}

export type NewSize = Pick<Size, 'code' | 'name' | 'sortOrder'> & Partial<Pick<Size, 'isHidden'>>;
export type SizeChanges = Partial<Omit<Size, 'id'>>;
export type NewColor = Pick<Color, 'code' | 'name' | 'hex'> & Partial<Pick<Color, 'isHidden'>>;
export type ColorChanges = Partial<Omit<Color, 'id'>>;
