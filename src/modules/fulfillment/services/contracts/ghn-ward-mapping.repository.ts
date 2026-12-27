import type { GhnWardMapping, GhnWardTarget, WardWithMapping } from '#src/modules/fulfillment/models/ghn-ward-mapping.model.js';

/** Persistence Port của `ghn_ward_mappings`. Hàm ghi nhập vào giao dịch đang mở nếu có. */
export abstract class GhnWardMappingRepository {
  /** Phường/xã đang hoạt động, chưa xếp thứ tự; `unmappedOnly` chỉ lấy phường chưa có dòng ánh xạ. */
  abstract listActiveWards(unmappedOnly: boolean): Promise<WardWithMapping[]>;
  /** `null` khi danh mục không có mã. */
  abstract findWard(wardCode: string): Promise<WardWithMapping | null>;
  abstract findByWardCodes(wardCodes: string[]): Promise<GhnWardMapping[]>;
  /** Thêm dòng khớp theo tên; phường đã có dòng (Admin vừa lưu) thì bỏ qua. Trả số dòng đã thêm. */
  abstract addAutomatic(mappings: ({ wardCode: string } & GhnWardTarget)[]): Promise<number>;
  /** Cập nhật dòng khớp theo tên; `false` khi Admin đã xác nhận dòng đó. */
  abstract updateAutomatic(wardCode: string, target: GhnWardTarget): Promise<boolean>;
  /** Ánh xạ Admin xác nhận: thêm hoặc thay dòng của phường. */
  abstract saveConfirmed(wardCode: string, target: GhnWardTarget, adminId: string): Promise<void>;
}
