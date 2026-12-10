/** Một Lần khoá: ai vô hiệu hoá Tài khoản, lúc nào, vì sao (Ticket 97). */
export interface NewAccountDisablement {
  userId: string;
  disabledBy: string;
  reason: string | null;
}

/** Ghi bảng `account_disablements`: chỉ thêm, không sửa. Gọi trong giao dịch đổi trạng thái của caller. */
export abstract class AccountDisablementRepository {
  abstract record(disablement: NewAccountDisablement): Promise<void>;
}
