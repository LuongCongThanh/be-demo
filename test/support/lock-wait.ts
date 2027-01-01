import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';

/** Chờ tới khi có `sessions` phiên của DB test đang đợi khoá, để test đua không phải đoán thời gian chờ. */
export async function waitForLockWait(prisma: PrismaService, sessions = 1): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const [{ waiting }] = await prisma.$queryRaw<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (waiting >= sessions) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('No session waited for the held lock');
}
