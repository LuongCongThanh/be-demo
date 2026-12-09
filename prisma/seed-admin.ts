type AdminSeedTransaction = {
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  user: {
    findFirst(args: { where: { role: 'ADMIN'; email: { not: string } }; select: { email: true } }): Promise<{ email: string } | null>;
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

export type AdminSeedResult = { status: 'skipped'; existingEmail: string } | { status: 'ensured'; email: string };

export async function ensureSingleAdmin(database: AdminSeedDatabase, email: string, passwordHash: string): Promise<AdminSeedResult> {
  return database.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('be-demo:admin-seed'))::text`;
    return ensureSingleAdminInTransaction(transaction, email, passwordHash);
  });
}

/**
 * Admin duy nhất (ADR 0023) dựa trên loại Tài khoản `ADMIN`: đã có Admin khác email thì bỏ qua. Quyền của Admin
 * là hằng số trong code, nên seed không gán Vai trò nào.
 */
export async function ensureSingleAdminInTransaction(
  transaction: AdminSeedTransaction,
  email: string,
  passwordHash: string,
): Promise<AdminSeedResult> {
  const otherAdmin = await transaction.user.findFirst({
    where: { role: 'ADMIN', email: { not: email } },
    select: { email: true },
  });
  if (otherAdmin) return { status: 'skipped', existingEmail: otherAdmin.email };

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
