import type { Paginated } from '#src/common/pagination/paginate.js';
import type { CustomerAccount, CustomerAccountDetail } from '#src/modules/user-profile/models/customer-account.model.js';
import type { CustomerDetailResponseDto } from '#src/modules/user-profile/admin/dto/customer-detail-response.dto.js';
import type { CustomerSummaryResponseDto } from '#src/modules/user-profile/admin/dto/customer-summary-response.dto.js';
import type { PaginatedCustomerResponseDto } from '#src/modules/user-profile/admin/dto/paginated-customer-response.dto.js';

export function toCustomerSummaryResponse(customer: CustomerAccount): CustomerSummaryResponseDto {
  return {
    id: customer.id,
    email: customer.email,
    fullName: customer.fullName,
    phone: customer.phone,
    status: customer.status,
    createdAt: customer.createdAt,
  };
}

export function toCustomerDetailResponse(customer: CustomerAccountDetail): CustomerDetailResponseDto {
  const { lastDisablement } = customer;
  return {
    ...toCustomerSummaryResponse(customer),
    hasPassword: customer.hasPassword,
    googleLinked: customer.googleLinked,
    lastDisablement: lastDisablement && {
      reason: lastDisablement.reason,
      disabledAt: lastDisablement.disabledAt,
      disabledBy: lastDisablement.disabledBy,
    },
  };
}

export function toPaginatedCustomerResponse(page: Paginated<CustomerAccount>): PaginatedCustomerResponseDto {
  return { ...page, data: page.data.map(toCustomerSummaryResponse) };
}
