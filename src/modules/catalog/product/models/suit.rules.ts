import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { GarmentType, type Gender } from '#src/modules/catalog/product/models/product.model.js';

/** Loại trang phục của các món một Bộ vest liên kết (BR-CAT-26.2); mỗi loại tối đa một món. */
export const SUIT_COMPONENT_TYPES = [GarmentType.JACKET, GarmentType.TROUSERS, GarmentType.WAISTCOAT] as const;
export type SuitComponentType = (typeof SUIT_COMPONENT_TYPES)[number];

/** Áo vest và Quần âu bắt buộc để Hàng có sẵn của Bộ vest hợp lệ; Gile là món thêm (BR-CAT-26.3, Q4). */
export const REQUIRED_SUIT_COMPONENT_TYPES = [GarmentType.JACKET, GarmentType.TROUSERS] as const;

export interface SuitComponentLink {
  garmentType: SuitComponentType;
  productId: string;
}

/** Áo vest, Quần âu, Gile: thứ tự cố định để response ổn định. */
export function sortSuitLinks<T extends { garmentType: SuitComponentType }>(links: T[]): T[] {
  return [...links].sort((a, b) => SUIT_COMPONENT_TYPES.indexOf(a.garmentType) - SUIT_COMPONENT_TYPES.indexOf(b.garmentType));
}

/** Sản phẩm được đề nghị làm món, đọc khi Admin liên kết. */
export interface SuitCandidate {
  id: string;
  garmentType: GarmentType | null;
  gender: Gender;
}

interface SuitTarget {
  garmentType: GarmentType | null;
  gender: Gender;
}

function isComponentType(type: GarmentType | null): type is SuitComponentType {
  return (SUIT_COMPONENT_TYPES as readonly (GarmentType | null)[]).includes(type);
}

/**
 * BR-CAT-26.1, 26.2, 28.3: chỉ Bộ vest liên kết món; mỗi món là Áo vest, Quần âu hoặc Gile, tối đa một món mỗi loại, cùng
 * Giới tính với Bộ vest. Nháp được thiếu món (BR-CAT-28.2). Trả liên kết theo thứ tự `ids`.
 */
export function assertSuitComponents(suit: SuitTarget, ids: string[], found: SuitCandidate[]): SuitComponentLink[] {
  if (suit.garmentType !== GarmentType.SUIT) {
    throw new InvalidInputError(`Only a product with garment type SUIT links components, this one has ${suit.garmentType ?? 'none'}`);
  }
  const byId = new Map(found.map((candidate) => [candidate.id, candidate]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length > 0) throw new InvalidInputError(`Unknown product: ${unknown.join(', ')}`);
  const links: SuitComponentLink[] = [];
  for (const { id, garmentType, gender } of ids.flatMap((id) => byId.get(id) ?? [])) {
    if (!isComponentType(garmentType)) {
      throw new InvalidInputError(`Product ${id} has garment type ${garmentType ?? 'none'}; a suit links only ${SUIT_COMPONENT_TYPES.join(', ')}`);
    }
    if (links.some((link) => link.garmentType === garmentType)) throw new InvalidInputError(`A suit links at most one ${garmentType}`);
    if (gender !== suit.gender) throw new InvalidInputError(`Product ${id} has gender ${gender}; the suit has gender ${suit.gender}`);
    links.push({ garmentType, productId: id });
  }
  return links;
}

/** Giá và tồn của Hàng có sẵn, cùng hình dạng với `ReadyToWearStats` của mapper. */
export interface SuitStats {
  prices: number[];
  inStock: boolean;
}

/**
 * BR-CAT-26.4, Q3: giá Bộ vest bằng tổng giá các món đang bán; thấp nhất = tổng giá thấp nhất, cao nhất = tổng giá cao nhất.
 * Còn hàng khi mọi món đang bán còn hàng.
 */
export function sumSuitStats(components: SuitStats[]): SuitStats {
  const priced = components.filter((component) => component.prices.length > 0);
  if (priced.length === 0) return { prices: [], inStock: false };
  const sum = (pick: (prices: number[]) => number) => priced.reduce((total, component) => total + pick(component.prices), 0);
  return {
    prices: [sum((prices) => Math.min(...prices)), sum((prices) => Math.max(...prices))],
    inStock: priced.every((component) => component.inStock),
  };
}
