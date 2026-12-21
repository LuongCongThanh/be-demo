import { Injectable } from '@nestjs/common';
import { AccountNameRepository } from '#src/modules/user-profile/services/contracts/account-name.repository.js';

/**
 * Class công khai duy nhất của `user-profile`: chỉ chứa hàm module khác cần. Hiện chỉ có họ tên cho sổ biến động
 * Tồn kho, ghép vào Port `ActorDirectory` của `inventory` tại composition root (ADR 0035).
 */
@Injectable()
export class UserProfileService {
  constructor(private readonly names: AccountNameRepository) {}

  /** Họ tên theo id Tài khoản; id không tồn tại không có khoá, Tài khoản chưa có họ tên có giá trị `null`. */
  fullNamesOf(userIds: string[]): Promise<Map<string, string | null>> {
    return this.names.fullNamesOf([...new Set(userIds)]);
  }
}
