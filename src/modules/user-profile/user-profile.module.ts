import { Module } from '@nestjs/common';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { DataAccessLogModule } from '#src/infrastructure/data-access-log/data-access-log.module.js';
import { AuthModule } from '#src/modules/auth/auth.module.js';
import { FulfillmentModule } from '#src/modules/fulfillment/fulfillment.module.js';
import { AdminStaffController } from '#src/modules/user-profile/admin/controllers/admin-staff.controller.js';
import { AdminCustomersController } from '#src/modules/user-profile/admin/controllers/admin-customers.controller.js';
import { CustomerAccountService } from '#src/modules/user-profile/services/customer-account.service.js';
import { CustomerAccountRepository } from '#src/modules/user-profile/services/contracts/customer-account.repository.js';
import { PersonalDataAccessLog } from '#src/modules/user-profile/services/contracts/personal-data-access-log.port.js';
import { PrismaCustomerAccountRepository } from '#src/modules/user-profile/data/prisma-customer-account.repository.js';
import { RecordedPersonalDataAccessLog } from '#src/modules/user-profile/data/recorded-personal-data-access-log.js';
import { CustomerProfileService } from '#src/modules/user-profile/services/customer-profile.service.js';
import { CustomerProfileRepository } from '#src/modules/user-profile/services/contracts/customer-profile.repository.js';
import { StaffAccountRepository } from '#src/modules/user-profile/services/contracts/staff-account.repository.js';
import { StaffAccountService } from '#src/modules/user-profile/services/staff-account.service.js';
import { StaffInvitationService } from '#src/modules/user-profile/services/staff-invitation.service.js';
import { StaffStatusService } from '#src/modules/user-profile/services/staff-status.service.js';
import { PrismaCustomerProfileRepository } from '#src/modules/user-profile/data/prisma-customer-profile.repository.js';
import { PrismaStaffAccountRepository } from '#src/modules/user-profile/data/prisma-staff-account.repository.js';
import { MeController } from '#src/modules/user-profile/api/controllers/me.controller.js';
import { MeAddressesController } from '#src/modules/user-profile/storefront/controllers/me-addresses.controller.js';
import { MyAccountService } from '#src/modules/user-profile/services/my-account.service.js';
import { UserProfileService } from '#src/modules/user-profile/services/user-profile.service.js';
import { AccountNameRepository } from '#src/modules/user-profile/services/contracts/account-name.repository.js';
import { PrismaAccountNameRepository } from '#src/modules/user-profile/data/prisma-account-name.repository.js';

/**
 * Thông tin cá nhân của Tài khoản: Hồ sơ và sổ địa chỉ của Khách hàng (`/me*`), Admin quản lý
 * Tài khoản Quản lý shop (`/admin/staff*`), Quản lý shop và Admin xem Tài khoản Khách hàng (`/admin/customers*`). Sở hữu cột hồ sơ của `users` và `customer_addresses`;
 * mọi thay đổi về đăng nhập, Trạng thái hay Phiên đăng nhập đi qua `AuthService`. Export `UserProfileService` (họ tên
 * theo id) cho composition root (ADR 0035).
 */
@Module({
  imports: [AuthModule, FulfillmentModule, AuditModule, DataAccessLogModule],
  controllers: [MeController, MeAddressesController, AdminStaffController, AdminCustomersController],
  providers: [
    CustomerProfileService,
    CustomerAccountService,
    MyAccountService,
    UserProfileService,
    PrismaAccountNameRepository,
    { provide: AccountNameRepository, useExisting: PrismaAccountNameRepository },
    StaffAccountService,
    StaffInvitationService,
    StaffStatusService,
    PrismaCustomerProfileRepository,
    PrismaStaffAccountRepository,
    PrismaCustomerAccountRepository,
    RecordedPersonalDataAccessLog,
    { provide: CustomerProfileRepository, useExisting: PrismaCustomerProfileRepository },
    { provide: StaffAccountRepository, useExisting: PrismaStaffAccountRepository },
    { provide: CustomerAccountRepository, useExisting: PrismaCustomerAccountRepository },
    { provide: PersonalDataAccessLog, useExisting: RecordedPersonalDataAccessLog },
  ],
  exports: [UserProfileService],
})
export class UserProfileModule {}
