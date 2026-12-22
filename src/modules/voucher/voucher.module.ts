import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AdminVoucherController } from '#src/modules/voucher/admin/controllers/admin-voucher.controller.js';
import { AdminVoucherService } from '#src/modules/voucher/services/admin-voucher.service.js';
import { VoucherRepository } from '#src/modules/voucher/services/contracts/voucher.repository.js';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { PrismaVoucherRepository } from '#src/modules/voucher/data/prisma-voucher.repository.js';

/** Voucher và lượt dùng (BR-VCH-*). Back-office CRUD; `VoucherService` (public) cho checkout áp mã. */
@Module({
  // PassportModule cấp AuthModuleOptions cho JwtAuthGuard (@Authorize); strategy 'jwt' do AuthModule đăng ký.
  imports: [PassportModule.register({}), AuditModule],
  controllers: [AdminVoucherController],
  providers: [AdminVoucherService, VoucherService, PrismaVoucherRepository, { provide: VoucherRepository, useExisting: PrismaVoucherRepository }],
  exports: [VoucherService],
})
export class VoucherModule {}
