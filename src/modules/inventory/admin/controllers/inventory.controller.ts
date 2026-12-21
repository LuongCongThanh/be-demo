import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { AdminInventoryService } from '#src/modules/inventory/services/admin-inventory.service.js';
import { InventoryOverviewService } from '#src/modules/inventory/services/inventory-overview.service.js';
import { InventoryListQueryDto, PaginatedInventoryStockDto } from '#src/modules/inventory/admin/dto/inventory-list.dto.js';
import { InventoryMovementsQueryDto, PaginatedInventoryMovementsDto } from '#src/modules/inventory/admin/dto/inventory-movements.dto.js';
import {
  AdjustInventoryDto,
  CreateStockCountDto,
  InventoryLevelResponseDto,
  StockCountResponseDto,
} from '#src/modules/inventory/admin/dto/inventory.dto.js';

@ApiTags(API_TAGS.ADMIN_INVENTORY.name)
@Controller('admin/inventory')
export class InventoryController {
  constructor(
    private readonly service: AdminInventoryService,
    private readonly overview: InventoryOverviewService,
  ) {}

  @Get()
  @Authorize(Permission.OPERATIONS_INVENTORY_VIEW)
  @ApiOperation({ summary: 'List stock per Variant, searchable by SKU or product name and filterable by available quantity below a threshold' })
  @ApiOkResponse({ type: PaginatedInventoryStockDto })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() query: InventoryListQueryDto): Promise<PaginatedInventoryStockDto> {
    return this.overview.listStock(query);
  }

  // Khai trước `:variantId` để `movements` không bị bắt làm một variantId.
  @Get('movements')
  @Authorize(Permission.OPERATIONS_INVENTORY_VIEW)
  @ApiOperation({ summary: 'List the stock movement ledger, newest first, filtered by Variant, date range and type' })
  @ApiOkResponse({ type: PaginatedInventoryMovementsDto })
  @ApiErrorResponses(400, 401, 403)
  movements(@Query() query: InventoryMovementsQueryDto): Promise<PaginatedInventoryMovementsDto> {
    return this.overview.listMovements(query);
  }

  @Get(':variantId')
  @Authorize(Permission.OPERATIONS_INVENTORY_VIEW)
  @ApiOperation({ summary: 'Get the stock, reserved and available quantity of a Variant, with the largest allowed decrease' })
  @ApiOkResponse({ type: InventoryLevelResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Inventory not found'])
  get(@Param('variantId', ParseUUIDPipe) variantId: string): Promise<InventoryLevelResponseDto> {
    return this.service.getAvailability(variantId);
  }

  @Post(':variantId/adjust')
  @Authorize(Permission.OPERATIONS_INVENTORY_MANAGE)
  @ApiOperation({ summary: 'Adjust the stock of a Variant with a fixed reason (RECEIPT for a stock receipt) and record a movement' })
  @ApiCreatedResponse({ type: InventoryLevelResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Inventory not found'], [409, 'Delta is zero or the decrease exceeds the maximum'])
  adjust(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: AdjustInventoryDto,
  ): Promise<InventoryLevelResponseDto> {
    return this.service.adjust(variantId, user.sub, dto);
  }

  @Post(':variantId/counts')
  @Authorize(Permission.OPERATIONS_INVENTORY_MANAGE)
  @ApiOperation({ summary: 'Create a physical stock count snapshot' })
  @ApiCreatedResponse({ type: StockCountResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Inventory not found'])
  createCount(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateStockCountDto,
  ): Promise<StockCountResponseDto> {
    return this.service.createCount(variantId, user.sub, dto);
  }

  @Post('counts/:countId/confirm')
  @Authorize(Permission.OPERATIONS_INVENTORY_MANAGE)
  @ApiOperation({ summary: 'Confirm a stock count against current inventory' })
  @ApiCreatedResponse({ type: StockCountResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Stock count not found'], [409, 'The correction exceeds the maximum decrease'])
  confirmCount(@Param('countId', ParseUUIDPipe) countId: string, @CurrentUser() user: JwtPayload): Promise<StockCountResponseDto> {
    return this.service.confirmCount(countId, user.sub);
  }
}
