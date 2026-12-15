import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#src/common/pagination/pagination-meta.dto.js';
import { CustomerSummaryResponseDto } from '#src/modules/user-profile/admin/dto/customer-summary-response.dto.js';

export class PaginatedCustomerResponseDto {
  @ApiProperty({ type: [CustomerSummaryResponseDto] })
  data: CustomerSummaryResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
