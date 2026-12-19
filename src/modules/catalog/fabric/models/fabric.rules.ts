import { InvalidInputError } from '#src/common/errors/business-errors.js';

/** BR-CAT-24.1, Q2: miền cấp Super của len; cùng CHECK trong migration. */
export const MIN_SUPER_GRADE = 80;
export const MAX_SUPER_GRADE = 250;

/** BR-CAT-24.1: cấp Super trong 80–250 khi có; trọng lượng g/m lớn hơn 0. */
export function assertFabricSpecs({ superGrade, weightGramsPerMeter }: { superGrade?: number | null; weightGramsPerMeter?: number }): void {
  if (superGrade != null && (superGrade < MIN_SUPER_GRADE || superGrade > MAX_SUPER_GRADE)) {
    throw new InvalidInputError(`superGrade must be between ${MIN_SUPER_GRADE} and ${MAX_SUPER_GRADE}`);
  }
  if (weightGramsPerMeter !== undefined && weightGramsPerMeter <= 0) {
    throw new InvalidInputError('weightGramsPerMeter must be greater than 0');
  }
}

/** BR-CAT-11, Q10: Vải chỉ chọn mới được một màu đang hiện của bảng màu. */
export function assertSelectableColor(color: { isHidden: boolean } | null): void {
  if (!color) throw new InvalidInputError('colorId must reference a color of the palette');
  if (color.isHidden) throw new InvalidInputError('A hidden color cannot be chosen for a fabric');
}
