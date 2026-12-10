import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { AdminStaffController } from '#src/modules/user-profile/admin/controllers/admin-staff.controller.js';
import { CustomerProfileService } from '#src/modules/user-profile/application/customer-profile.service.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/application/ports/customer-profile.repository.js';
import { StaffAccountRepository } from '#src/modules/user-profile/application/ports/staff-account.repository.js';
import { StaffAccountService } from '#src/modules/user-profile/application/staff-account.service.js';
import { StaffInvitationService } from '#src/modules/user-profile/application/staff-invitation.service.js';
import { StaffStatusService } from '#src/modules/user-profile/application/staff-status.service.js';
import { PrismaCustomerProfileRepository } from '#src/modules/user-profile/infrastructure/prisma-customer-profile.repository.js';
import { PrismaStaffAccountRepository } from '#src/modules/user-profile/infrastructure/prisma-staff-account.repository.js';
import { MeController } from '#src/modules/user-profile/presentation/controllers/me.controller.js';
import { MeAddressesController } from '#src/modules/user-profile/storefront/controllers/me-addresses.controller.js';
import { MyAccountService } from '#src/modules/user-profile/application/my-account.service.js';

/**
 * Thông tin cá nhân của Tài khoản: Hồ sơ và sổ địa chỉ của Khách hàng (`/me*`), Admin quản lý
 * Tài khoản Quản lý shop (`/admin/staff*`). Sở hữu cột hồ sơ của `users` và `customer_addresses`;
 * mọi thay đổi về đăng nhập, Trạng thái hay Phiên đăng nhập đi qua `AuthService`.
 */
@Module({
  imports: [AuthModule, AuditModule],
  controllers: [MeController, MeAddressesController, AdminStaffController],
  providers: [
    CustomerProfileService,
    MyAccountService,
    StaffAccountService,
    StaffInvitationService,
    StaffStatusService,
    PrismaCustomerProfileRepository,
    PrismaStaffAccountRepository,
    { provide: CustomerProfileRepository, useExisting: PrismaCustomerProfileRepository },
    { provide: StaffAccountRepository, useExisting: PrismaStaffAccountRepository },
  ],
})
export class UserProfileModule {}
