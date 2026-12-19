import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { GarmentType, type Fit, type ProductStatus } from '#src/modules/catalog/product/models/product.model.js';
import { REQUIRED_SUIT_COMPONENT_TYPES } from '#src/modules/catalog/product/models/suit.rules.js';

/** BR-CAT-29: số ảnh tối thiểu (dòng `product_images` của chính Sản phẩm) để sang `ACTIVE`. */
export const MIN_PUBLISH_IMAGES = 3;

export interface OfferingFlags {
  readyToWearEnabled: boolean;
  bespokeEnabled: boolean;
}

export interface PublishState extends OfferingFlags {
  status: ProductStatus;
  bespokePriceFrom: bigint | null;
  weightGrams: number | null;
  garmentType: GarmentType | null;
  fit: Fit | null;
  /** Số Biến thể `ACTIVE` của Sản phẩm. */
  activeVariants: number;
  /** Số Vải đang hiện trong danh sách Vải của Sản phẩm (BR-CAT-25.2). */
  visibleFabrics: number;
  /** Bộ vest bật Hàng có sẵn: trạng thái các món đã liên kết (BR-CAT-26.3); rỗng với Sản phẩm khác. */
  suitComponents: SuitComponentState[];
}

/** Một món của Bộ vest, đủ để kiểm Hàng có sẵn của chính món đó (BR-CAT-20.2). */
export type SuitComponentState = Pick<PublishState, 'status' | 'readyToWearEnabled' | 'weightGrams' | 'garmentType' | 'fit' | 'activeVariants'>;

type ReadyToWearState = Pick<PublishState, 'weightGrams' | 'garmentType' | 'fit' | 'activeVariants'> & Partial<Pick<PublishState, 'suitComponents'>>;

/** BR-CAT-01, Q3: mọi Sản phẩm, kể cả Nháp, luôn bật ít nhất một Phương thức bán. */
export function assertOfferingSelected({ readyToWearEnabled, bespokeEnabled }: OfferingFlags): void {
  if (!readyToWearEnabled && !bespokeEnabled) {
    throw new InvalidInputError('A product must keep at least one offering enabled: ready-to-wear or bespoke');
  }
}

/**
 * BR-CAT-20.2, BR-CAT-22: các điều kiện còn thiếu của Hàng có sẵn (rỗng = hợp lệ). Bộ vest không cần Biến thể, cân nặng
 * hay Phom (BR-CAT-06, 26.1): chỉ cần các món bắt buộc bán được (BR-CAT-26.3).
 */
function readyToWearProblems(state: ReadyToWearState): string[] {
  if (state.garmentType === GarmentType.SUIT) return suitProblems(state.suitComponents ?? []);
  const problems: string[] = [];
  if (state.activeVariants < 1) problems.push('at least one active variant');
  if (state.weightGrams === null) problems.push('a weight');
  if (state.garmentType && !state.fit) problems.push(`a fit for garment type ${state.garmentType}`);
  return problems;
}

function suitProblems(components: SuitComponentState[]): string[] {
  return REQUIRED_SUIT_COMPONENT_TYPES.flatMap((type) => {
    const component = components.find((candidate) => candidate.garmentType === type);
    if (!component) return [`a linked ${type}`];
    return isReadyToWearSellable(component) ? [] : [`an ACTIVE ${type} with valid ready-to-wear`];
  });
}

/** Món bán được trong Bộ vest: `ACTIVE`, bật Hàng có sẵn và Hàng có sẵn hợp lệ (BR-CAT-26.3). */
export function isReadyToWearSellable(component: SuitComponentState): boolean {
  return component.status === 'ACTIVE' && component.readyToWearEnabled && readyToWearProblems(component).length === 0;
}

/** BR-CAT-20.3, BR-CAT-21: May đo cần Giá từ và ít nhất một Vải đang hiện. */
function bespokeProblems(state: PublishState): string[] {
  const problems: string[] = [];
  if (state.bespokePriceFrom === null) problems.push('a price from');
  if (state.visibleFabrics < 1) problems.push('at least one visible fabric');
  return problems;
}

/** Lý do Sản phẩm `ACTIVE` không có Phương thức bán hợp lệ; `null` khi hợp lệ hoặc không phải `ACTIVE`. */
function unpublishableReasons(state: PublishState): string[] | null {
  if (state.status !== 'ACTIVE') return null;
  const rtw = state.readyToWearEnabled ? readyToWearProblems(state) : null;
  const bespoke = state.bespokeEnabled ? bespokeProblems(state) : null;
  if (rtw?.length === 0 || bespoke?.length === 0) return null;
  return [rtw ? `ready-to-wear needs ${rtw.join(', ')}` : 'ready-to-wear is off', bespoke ? `bespoke needs ${bespoke.join(', ')}` : 'bespoke is off'];
}

/** Sản phẩm có đang thoả BR-CAT-20.4 không (không phải `ACTIVE` thì coi là thoả). */
export function isPublishable(state: PublishState): boolean {
  return unpublishableReasons(state) === null;
}

/**
 * BR-CAT-20.4/20.5: Sản phẩm `ACTIVE` phải có ít nhất một Phương thức bán bật và hợp lệ. Gọi ở mọi thao tác có thể làm
 * Sản phẩm `ACTIVE` mất điều kiện; trạng thái khác không bị kiểm (BR-CAT-28).
 */
export function assertPublishable(state: PublishState): void {
  const reasons = unpublishableReasons(state);
  if (reasons) throw new InvalidInputError(`An ACTIVE product needs at least one valid offering: ${reasons.join('; ')}`);
}

/** BR-CAT-29: sang hoặc giữ `ACTIVE` cần đủ ảnh; tồn kho không liên quan. */
export function assertEnoughImagesToPublish(imageCount: number): void {
  if (imageCount < MIN_PUBLISH_IMAGES) {
    throw new InvalidInputError(`An ACTIVE product needs at least ${MIN_PUBLISH_IMAGES} images, but has ${imageCount}`);
  }
}
