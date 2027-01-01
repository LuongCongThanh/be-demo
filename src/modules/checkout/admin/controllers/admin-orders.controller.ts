import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { permissionsOf } from '#src/security/contracts/role-permissions.js';
import { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderHandoverService } from '#src/modules/checkout/services/order-handover.service.js';
import { OrderContactService } from '#src/modules/checkout/services/order-contact.service.js';
import { OrderRestockService } from '#src/modules/checkout/services/order-restock.service.js';
import { OrderFlagResolutionService } from '#src/modules/checkout/services/order-flag-resolution.service.js';
import { StaffOrderTransitionsService } from '#src/modules/checkout/services/staff-order-transitions.service.js';
import { ListAdminOrdersQueryDto } from '#src/modules/checkout/admin/dto/admin-order-query.dto.js';
import { AdminOrderDetailDto, PaginatedAdminOrdersResponseDto } from '#src/modules/checkout/admin/dto/admin-order-response.dto.js';
import { BulkOrderActionDto, BulkOrderActionResponseDto, CancelOrderDto } from '#src/modules/checkout/admin/dto/staff-order-action.dto.js';
import { UpdateOrderContactDto } from '#src/modules/checkout/admin/dto/order-contact.dto.js';
import { toAdminOrderDetail, toAdminOrderPage, toBulkOrderResponse } from '#src/modules/checkout/admin/mappers/admin-order-response.mapper.js';

/**
 * Quản lý shop và Admin xem và xử lý đơn trên back-office (US-601, US-602, US-604 AC1, US-609, US-610). Route hàng loạt
 * (`/confirm`, `/start-packing`) và route một đơn (`/:id/...`) khác số đoạn path nên không bắt nhầm nhau.
 */
@ApiTags(API_TAGS.ADMIN_ORDERS.name)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(
    private readonly orders: AdminOrdersService,
    private readonly transitions: StaffOrderTransitionsService,
    private readonly handover: OrderHandoverService,
    private readonly flags: OrderFlagResolutionService,
    private readonly contact: OrderContactService,
    private readonly restocks: OrderRestockService,
  ) {}

  @Get()
  @Authorize(Permission.OPERATIONS_ORDER_VIEW)
  @ApiOperation({
    summary:
      'List orders newest first, filtered by status, payment method, placement window, customer, open flag type and goods awaiting restock, or found by order number or phone',
  })
  @ApiOkResponse({ type: PaginatedAdminOrdersResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async list(@Query() query: ListAdminOrdersQueryDto, @CurrentUser() user: JwtPayload): Promise<PaginatedAdminOrdersResponseDto> {
    const { page, limit, status, paymentMethod, from, to, q, customerId, flag } = query;
    const awaitingRestock = query.awaitingRestock === 'true';
    const filters = { page, limit, status, paymentMethod, from, to, q, customerId, flag, awaitingRestock };
    return toAdminOrderPage(await this.orders.list(filters, { actorUserId: user.sub }));
  }

  @Get(':id')
  @Authorize(Permission.OPERATIONS_ORDER_VIEW)
  @ApiOperation({
    summary: 'Get an order with its lines as placed, status history with actor names, allowed actions and COD return-to-sender history',
  })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Order not found'])
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.orders.view(id, { canManage: canManageOrders(user), actorUserId: user.sub }));
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({
    summary: 'Confirm several COD orders (T6) in one request; each order gets its own result and a failing one does not stop the rest',
  })
  @ApiOkResponse({ type: BulkOrderActionResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async confirmMany(@Body() { orderIds }: BulkOrderActionDto, @CurrentUser() user: JwtPayload): Promise<BulkOrderActionResponseDto> {
    return toBulkOrderResponse(await this.transitions.changeMany(orderIds, 'CONFIRM', { actorUserId: user.sub }));
  }

  @Post('start-packing')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({ summary: 'Start packing several confirmed COD orders (T8) in one request; each order gets its own result' })
  @ApiOkResponse({ type: BulkOrderActionResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async startPackingMany(@Body() { orderIds }: BulkOrderActionDto, @CurrentUser() user: JwtPayload): Promise<BulkOrderActionResponseDto> {
    return toBulkOrderResponse(await this.transitions.changeMany(orderIds, 'START_PACKING', { actorUserId: user.sub }));
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({ summary: 'Confirm a placed COD order (T6) and record the change in its history and the audit log' })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Order not found'], [409, 'Order cannot move from its status (code invalid_transition)'])
  async confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.transitions.change(id, 'CONFIRM', { actorUserId: user.sub }));
  }

  @Post(':id/start-packing')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({ summary: 'Move a confirmed COD order to packing (T8); the customer can no longer cancel it' })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Order not found'], [409, 'Order cannot move from its status (code invalid_transition)'])
  async startPacking(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.transitions.change(id, 'START_PACKING', { actorUserId: user.sub }));
  }

  @Post(':id/hand-over')
  @HttpCode(HttpStatus.ACCEPTED)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({
    summary: 'Hand a packing order over to GHN: the shipment is created in the background and the order ships once GHN accepts it',
  })
  @ApiAcceptedResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(
    400,
    401,
    403,
    [404, 'Order not found'],
    [409, 'Order is not packing (code invalid_transition) or already has a shipment in progress (code shipment_in_progress)'],
  )
  async handOver(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.handover.handOver(id, user.sub));
  }

  @Patch(':id/contact')
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({
    summary: 'Correct the contact name, phone or street address of an order before it has a shipment; the old and new values are audited',
  })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(
    400,
    401,
    403,
    [404, 'Order not found'],
    [409, 'Order is past packing (code contact_not_editable) or already has a shipment in progress (code shipment_in_progress)'],
  )
  async updateContact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { contactName, contactPhone, shippingAddress }: UpdateOrderContactDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.contact.update(id, { contactName, contactPhone, shippingAddress }, user.sub));
  }

  @Post(':id/flags/:flagId/resolve')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({ summary: 'Resolve an order flag once it is handled; the flag is kept with who resolved it and when' })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(
    400,
    401,
    403,
    [404, 'Order not found, or the order has no such flag'],
    [409, 'Flag is already resolved (code flag_already_resolved)'],
  )
  async resolveFlag(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('flagId', ParseUUIDPipe) flagId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.flags.resolve(id, flagId, user.sub));
  }

  @Post(':id/restock')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({
    summary:
      'Confirm that the goods of an order returned to sender, or cancelled before they left the warehouse, are back: stock grows once, the status stays',
  })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(
    400,
    401,
    403,
    [404, 'Order not found'],
    [
      409,
      'Order has no goods waiting to go back to stock (code restock_not_awaited), or its shipment exception is still open (code shipment_exception_open)',
    ],
  )
  async restock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.restocks.restock(id, user.sub));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_ORDER_MANAGE)
  @ApiOperation({
    summary:
      'Cancel a COD order with a reason: placed, confirmed or packing (T7, T9) returns stock and the voucher use once; shipping (T14) needs an open shipment exception and where the goods are',
  })
  @ApiOkResponse({ type: AdminOrderDetailDto })
  @ApiErrorResponses(
    [400, 'Invalid input, goods missing for a shipping order, or goods sent for another order'],
    401,
    403,
    [404, 'Order not found'],
    [409, 'Order cannot move from its status (code invalid_transition) or GHN is still creating its shipment (code shipment_creation_pending)'],
  )
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { reason, goods }: CancelOrderDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<AdminOrderDetailDto> {
    return toAdminOrderDetail(await this.transitions.change(id, 'CANCEL', { actorUserId: user.sub, reason, goods }));
  }
}

function canManageOrders(user: JwtPayload): boolean {
  return permissionsOf(user.role).includes(Permission.OPERATIONS_ORDER_MANAGE);
}
