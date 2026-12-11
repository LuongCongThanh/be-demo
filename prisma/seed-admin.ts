export type AccountType = 'ADMIN' | 'STAFF' | 'CUSTOMER';

type AdminRef = { id: string; email: string };

export type AdminSeedTransaction = {
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  user: {
    findFirst(args: { where: { role: 'ADMIN'; email: { not: string } }; select: { id: true; email: true } }): Promise<AdminRef | null>;
    findUnique(args: { where: { email: string }; select: { role: true } }): Promise<{ role: AccountType } | null>;
    update(args: {
      where: { id: string };
      data: { email: string; passwordHash: string; sessionVersion: { increment: 1 } };
      select: { email: true };
    }): Promise<{ email: string }>;
    create(args: {
      data: {
        email: string;
        passwordHash: string;
        fullName: string;
        phone: string;
        role: 'ADMIN';
        status: 'ACTIVE';
        emailVerifiedAt: Date;
      };
      select: { email: true };
    }): Promise<{ email: string }>;
  };
  refreshToken: {
    updateMany(args: { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } }): Promise<{ count: number }>;
  };
};

export type AdminSeedDatabase = {
  $transaction<T>(work: (transaction: AdminSeedTransaction) => Promise<T>): Promise<T>;
};

export type AdminSeedInput = {
  email: string;
  passwordHash: string;
  /** Outside production, an Admin with another email is moved to `email` and `passwordHash` (ADR 0031). */
  allowTakeover: boolean;
};

export type AdminSeedResult =
  { status: 'skipped'; existingEmail: string } | { status: 'ensured'; email: string } | { status: 'renamed'; previousEmail: string; email: string };

export async function ensureSingleAdmin(database: AdminSeedDatabase, input: AdminSeedInput): Promise<AdminSeedResult> {
  return database.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('be-demo:admin-seed'))::text`;
    return ensureSingleAdminInTransaction(transaction, input);
  });
}

/**
 * Admin duy nhất (ADR 0023) dựa trên loại Tài khoản `ADMIN`. Đã có Admin khác email: production bỏ qua; môi trường
 * khác chuyển Admin đó sang email và mật khẩu bootstrap để mọi máy dev cùng một Admin (ADR 0031). Email bootstrap
 * thuộc Tài khoản không phải Admin thì dừng, không sửa gì. Quyền của Admin là hằng số trong code, nên seed không gán
 * Vai trò nào.
 */
export async function ensureSingleAdminInTransaction(transaction: AdminSeedTransaction, input: AdminSeedInput): Promise<AdminSeedResult> {
  const { email, passwordHash, allowTakeover } = input;
  const otherAdmin = await transaction.user.findFirst({
    where: { role: 'ADMIN', email: { not: email } },
    select: { id: true, email: true },
  });
  if (otherAdmin && !allowTakeover) return { status: 'skipped', existingEmail: otherAdmin.email };

  const holder = await transaction.user.findUnique({ where: { email }, select: { role: true } });
  if (otherAdmin) {
    if (holder) throw emailTakenError(email, holder.role, `move Admin ${otherAdmin.email}`);
    return moveAdminToBootstrapEmail(transaction, otherAdmin, input);
  }
  // Admin đã đúng email: không ghi đè mật khẩu người dùng có thể đã đổi.
  if (holder?.role === 'ADMIN') return { status: 'ensured', email };
  if (holder) throw emailTakenError(email, holder.role, 'create the Admin');

  const admin = await transaction.user.create({
    data: {
      email,
      passwordHash,
      fullName: 'Admin',
      phone: '0000000000',
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
    select: { email: true },
  });
  return { status: 'ensured', email: admin.email };
}

function emailTakenError(email: string, role: AccountType, action: string): Error {
  return new Error(`Cannot ${action} with ${email}: a ${role} account already uses that email. Resolve it by hand, then seed again.`);
}

async function moveAdminToBootstrapEmail(
  transaction: AdminSeedTransaction,
  otherAdmin: AdminRef,
  { email, passwordHash }: AdminSeedInput,
): Promise<AdminSeedResult> {
  // Như PUT /me/password: tăng sessionVersion để access token cũ hết hiệu lực và thu hồi refresh token.
  const admin = await transaction.user.update({
    where: { id: otherAdmin.id },
    data: { email, passwordHash, sessionVersion: { increment: 1 } },
    select: { email: true },
  });
  await transaction.refreshToken.updateMany({
    where: { userId: otherAdmin.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { status: 'renamed', previousEmail: otherAdmin.email, email: admin.email };
}
