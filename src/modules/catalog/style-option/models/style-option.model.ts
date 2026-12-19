/** Kiểu ve (`LAPEL`, Áo vest và Bộ vest) hoặc Kiểu cổ (`COLLAR`, Sơ mi) của May đo (BR-CAT-25.3). */
export const StyleOptionKind = { LAPEL: 'LAPEL', COLLAR: 'COLLAR' } as const;
export type StyleOptionKind = (typeof StyleOptionKind)[keyof typeof StyleOptionKind];

/** Một Kiểu ve hoặc Kiểu cổ: tên, ảnh người mẫu mặc kiểu đó, chỉ hiện hoặc ẩn (BR-CAT-25.4). */
export interface StyleOption {
  id: string;
  kind: StyleOptionKind;
  name: string;
  imageStorageKey: string | null;
  isHidden: boolean;
}

export interface NewStyleOption {
  name: string;
  isHidden?: boolean;
}

export type StyleOptionChanges = Partial<NewStyleOption>;
