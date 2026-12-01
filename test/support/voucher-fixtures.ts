import { randomUUID } from 'node:crypto';
import type { PrismaService } from '#src/infrastructure/database/prisma.service.js';
import type { Prisma } from '#src/generated/prisma/client.js';

/** Voucher tạo thẳng bằng Prisma với giá trị mặc định hợp lệ; ghi đè được từng trường. */
export class VoucherFixtures {
  private readonly ids: string[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly codePrefix: string,
  ) {}

  async create(createdById: string, overrides: Partial<Prisma.VoucherUncheckedCreateInput> = {}) {
    const voucher = await this.prisma.voucher.create({
      data: {
        code: `${this.codePrefix}V${randomUUID().slice(0, 8).toUpperCase()}`,
        type: 'FIXED',
        value: 10_000n,
        minSubtotal: 0n,
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 86_400_000),
        isActive: true,
        createdById,
        ...overrides,
      },
    });
    this.ids.push(voucher.id);
    return voucher;
  }

  /** Xoá lượt dùng rồi Voucher. Gọi sau khi spec đã xoá đơn hàng của mình. */
  async cleanup(): Promise<void> {
    if (this.ids.length === 0) return;
    await this.prisma.voucherUsage.deleteMany({ where: { voucherId: { in: this.ids } } });
    await this.prisma.voucher.deleteMany({ where: { id: { in: this.ids } } });
  }
}
