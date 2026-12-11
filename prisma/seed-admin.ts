type AccountType = 'ADMIN' | 'STAFF' | 'CUSTOMER';

export type AdminSeedTransaction = {
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  user: {
    findFirst(args: {
      where: { role: 'ADMIN'; email: { not: string } };
      select: { id: true; email: true };
    }): Promise<{ id: string; email: string } | null>;
    findUnique(args: { where: { email: string }; select: { role: true } }): Promise<{ role: AccountType } | null>;
    update(args: {
      where: { id: string };
      data: { email: string; passwordHash: string; sessionVersion: { increment: 1 } };
      select: { email: true };
    }): Promise<{ email: string }>;
    upsert(args: {
      where: { email: string };
      update: { role: 'ADMIN' };
      create: {
        email: string;
        passwordHash: string;
        fullName: string;
        phone: string;
        role: 'ADMIN';
        status: 'ACTIVE';
        emailVerifiedAt: Date;
      };
    }): Promise<{ id: string; email: string }>;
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
 * khác chuyển Admin đó sang email và mật khẩu bootstrap để mọi máy dev cùng một Admin (ADR 0031). Quyền của Admin là
 * hằng số trong code, nên seed không gán Vai trò nào.
 */
export async function ensureSingleAdminInTransaction(transaction: AdminSeedTransaction, input: AdminSeedInput): Promise<AdminSeedResult> {
  const { email, passwordHash, allowTakeover } = input;
  const otherAdmin = await transaction.user.findFirst({
    where: { role: 'ADMIN', email: { not: email } },
    select: { id: true, email: true },
  });
  if (otherAdmin && !allowTakeover) return { status: 'skipped', existingEmail: otherAdmin.email };
  if (otherAdmin) return moveAdminToBootstrapEmail(transaction, otherAdmin, input);

  // Email đã có: chỉ đảm bảo loại ADMIN, không ghi đè mật khẩu người dùng có thể đã đổi.
  const admin = await transaction.user.upsert({
    where: { email },
    update: { role: 'ADMIN' },
    create: {
      email,
      passwordHash,
      fullName: 'Admin',
      phone: '0000000000',
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  });
  return { status: 'ensured', email: admin.email };
}

async function moveAdminToBootstrapEmail(
  transaction: AdminSeedTransaction,
  otherAdmin: { id: string; email: string },
  { email, passwordHash }: AdminSeedInput,
): Promise<AdminSeedResult> {
  const holder = await transaction.user.findUnique({ where: { email }, select: { role: true } });
  if (holder) {
    throw new Error(
      `Cannot move Admin ${otherAdmin.email} to ${email}: a ${holder.role} account already uses that email. Resolve it by hand, then seed again.`,
    );
  }
  // Mật khẩu đổi thì phiên cũ hết hạn, giống PUT /me/password.
  const admin = await transaction.user.update({
    where: { id: otherAdmin.id },
    data: { email, passwordHash, sessionVersion: { increment: 1 } },
    select: { email: true },
  });
  return { status: 'renamed', previousEmail: otherAdmin.email, email: admin.email };
}
