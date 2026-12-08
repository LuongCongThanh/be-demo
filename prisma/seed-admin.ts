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
  userRole: {
    upsert(args: {
      where: { userId_roleId: { userId: string; roleId: string } };
      update: Record<string, never>;
      create: { userId: string; roleId: string };
    }): Promise<unknown>;
  };
};

export type AdminSeedDatabase = {
  $transaction<T>(work: (transaction: AdminSeedTransaction) => Promise<T>): Promise<T>;
};

export type AdminSeedResult = { status: 'skipped'; existingEmail: string } | { status: 'ensured'; email: string };

export async function ensureSingleAdmin(database: AdminSeedDatabase, email: string, passwordHash: string, roleId: string): Promise<AdminSeedResult> {
  return database.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('be-demo:admin-seed'))::text`;
    return ensureSingleAdminInTransaction(transaction, email, passwordHash, roleId);
  });
}

export async function ensureSingleAdminInTransaction(
  transaction: AdminSeedTransaction,
  email: string,
  passwordHash: string,
  roleId: string,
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
  await transaction.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId } },
    update: {},
    create: { userId: admin.id, roleId },
  });
  return { status: 'ensured', email: admin.email };
}
