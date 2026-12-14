import { AuthService, type SignInMethods } from '#src/modules/auth/services/auth.service.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/services/contracts/customer-profile.repository.js';
import type { CustomerProfileRecord, ProfileChanges } from '#src/modules/user-profile/models/customer-profile.model.js';

const notUsed = (): never => {
  throw new Error('not used by the service under test');
};

/** In-memory profile columns of `users`; the address book is not reachable from `MyAccountService`. */
export class InMemoryProfiles extends CustomerProfileRepository {
  readonly rows = new Map<string, CustomerProfileRecord>();

  add(over: Partial<CustomerProfileRecord> & { id: string }): CustomerProfileRecord {
    const row: CustomerProfileRecord = {
      email: `${over.id}@x.local`,
      fullName: null,
      phone: null,
      interfaceLocale: 'vi',
      emailLocale: 'vi',
      ...over,
    };
    this.rows.set(row.id, row);
    return row;
  }

  async getById(id: string): Promise<CustomerProfileRecord> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`no account ${id}`);
    return { ...row };
  }
  async updateProfile(id: string, changes: ProfileChanges): Promise<CustomerProfileRecord> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`no account ${id}`);
    Object.assign(row, changes);
    return { ...row };
  }
  listAddresses = notUsed;
  findAddress = notUsed;
  clearDefaultAddress = notUsed;
  createAddress = notUsed;
  updateAddress = notUsed;
  deleteAddress = notUsed;
}

/** `AuthService` answering only `signInMethodsOf`, from a map the spec fills. */
export class FakeSignInMethods extends AuthService {
  readonly methods = new Map<string, SignInMethods>();

  constructor() {
    super(undefined as never, undefined as never);
  }

  override async signInMethodsOf(accountId: string): Promise<SignInMethods> {
    return this.methods.get(accountId) ?? { hasPassword: false, googleLinked: false };
  }
}
