import type { CustomerAddress } from '#src/modules/user-profile/domain/customer-profile.model.js';
import type { CustomerAddressResponseDto } from '#src/modules/user-profile/storefront/dto/customer-address-response.dto.js';

export function toCustomerAddressResponse(address: CustomerAddress): CustomerAddressResponseDto {
  return {
    id: address.id,
    fullName: address.fullName,
    phone: address.phone,
    provinceCode: address.provinceCode,
    provinceName: address.provinceName,
    wardCode: address.wardCode,
    wardName: address.wardName,
    addressLine: address.addressLine,
    isDefault: address.isDefault,
    createdAt: address.createdAt,
    updatedAt: address.updatedAt,
  };
}
