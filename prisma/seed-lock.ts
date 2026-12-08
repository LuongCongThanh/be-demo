import { PrismaClient, type Prisma } from '../src/generated/prisma/client.js';

export async function withSeedLock<Result>(
  database: Pick<PrismaClient, '$transaction'>,
  seed: (transaction: Prisma.TransactionClient) => Promise<Result>,
): Promise<Result> {
  return database.$transaction(
    async (transaction) => {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('be-demo:seed'))::text`;
      return seed(transaction);
    },
    { maxWait: 30_000, timeout: 60_000 },
  );
}
