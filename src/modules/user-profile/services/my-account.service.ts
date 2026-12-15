import { Injectable } from '@nestjs/common';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import { permissionsOf } from '#src/security/contracts/role-permissions.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/services/contracts/customer-profile.repository.js';
import type { CustomerProfileRecord, ProfileChanges } from '#src/modules/user-profile/models/customer-profile.model.js';

type AccountType = JwtPayload['role'];
type Locale = 'vi' | 'en';

/** Tài khoản đang gọi; `accountType` lấy từ access token, JWT strategy đã đối chiếu với DB ở request này. */
export interface Caller {
  accountId: string;
  accountType: AccountType;
}

interface MyAccountBase {
  id: string;
  email: string;
  fullName: string | null;
  accountType: AccountType;
}

export interface MyCustomerAccount extends MyAccountBase {
  phone: string | null;
  interfaceLocale: Locale;
  emailLocale: Locale;
  hasPassword: boolean;
  googleLinked: boolean;
}

export interface MyInternalAccount extends MyAccountBase {
  role: Exclude<AccountType, 'CUSTOMER'>;
  permissions: Permission[];
}

export type MyAccount = MyCustomerAccount | MyInternalAccount;

/** Trường hồ sơ chỉ Khách hàng có (US-506 AC1); Tài khoản nội bộ chỉ sửa họ tên (US-1204 AC1). */
const CUSTOMER_ONLY_FIELDS = ['phone', 'interfaceLocale', 'emailLocale'] as const;

const toLocale = (value: string): Locale => (value === 'en' ? 'en' : 'vi');

/**
 * `GET`/`PATCH /me` cho mọi loại Tài khoản (user-profile.md §4.2). Quyền tính từ hằng số theo loại Tài khoản; đây là
 * nơi duy nhất client đọc Quyền (JWT không mang claim `permissions`). Không sửa email.
 */
@Injectable()
export class MyAccountService {
  constructor(
    private readonly profiles: CustomerProfileRepository,
    private readonly auth: AuthService,
  ) {}

  async getMe(caller: Caller): Promise<MyAccount> {
    return this.toMyAccount(caller, await this.profiles.getById(caller.accountId));
  }

  async updateMe(caller: Caller, changes: ProfileChanges): Promise<MyAccount> {
    if (caller.accountType !== 'CUSTOMER') {
      const refused = CUSTOMER_ONLY_FIELDS.filter((field) => changes[field] !== undefined);
      if (refused.length > 0) throw new InvalidInputError(`Only customer accounts can change: ${refused.join(', ')}`);
    }
    return this.toMyAccount(caller, await this.profiles.updateProfile(caller.accountId, changes));
  }

  private async toMyAccount(caller: Caller, profile: CustomerProfileRecord): Promise<MyAccount> {
    const base: MyAccountBase = { id: profile.id, email: profile.email, fullName: profile.fullName, accountType: caller.accountType };
    if (caller.accountType === 'CUSTOMER') {
      const methods = await this.auth.signInMethodsOf(caller.accountId);
      return {
        ...base,
        phone: profile.phone,
        interfaceLocale: toLocale(profile.interfaceLocale),
        emailLocale: toLocale(profile.emailLocale),
        ...methods,
      };
    }
    return { ...base, role: caller.accountType, permissions: [...permissionsOf(caller.accountType)].sort() };
  }
}
