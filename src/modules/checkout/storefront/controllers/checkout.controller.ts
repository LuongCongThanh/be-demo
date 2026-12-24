import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CheckoutQuoteService } from '#src/modules/checkout/services/checkout-quote.service.js';
import { PlaceCodOrderService } from '#src/modules/checkout/services/place-cod-order.service.js';
import { CreateCheckoutQuoteDto } from '#src/modules/checkout/storefront/dto/create-checkout-quote.dto.js';
import { CheckoutQuoteResponseDto } from '#src/modules/checkout/storefront/dto/checkout-quote-response.dto.js';
import { PlaceCodOrderDto } from '#src/modules/checkout/storefront/dto/place-cod-order.dto.js';
import { PlacedOrderResponseDto } from '#src/modules/checkout/storefront/dto/placed-order-response.dto.js';
import { toOrderResponse, toQuoteResponse } from '#src/modules/checkout/storefront/mappers/checkout-response.mapper.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Tính thử và đặt đơn chỉ cho Khách hàng Hoạt động đang đăng nhập (BR-ORD-12, ADR 0027). */
@ApiTags(API_TAGS.STOREFRONT_CHECKOUT.name)
@Controller('checkout')
@AuthorizeAccountType('CUSTOMER')
export class CheckoutController {
  constructor(
    private readonly quotes: CheckoutQuoteService,
    private readonly orders: PlaceCodOrderService,
  ) {}

  @Post('quote')
  @ApiOperation({ summary: 'Calculate a 15-minute checkout quote without reserving inventory' })
  @ApiCreatedResponse({ type: CheckoutQuoteResponseDto })
  @ApiErrorResponses([400, 'Invalid input; code `invalid_province` or `invalid_ward` when the delivery codes are not in GET /provinces'], 401, 403, [
    404,
    'Variant not found',
  ])
  async quote(@Body() dto: CreateCheckoutQuoteDto, @CurrentUser() user: JwtPayload): Promise<CheckoutQuoteResponseDto> {
    return toQuoteResponse(await this.quotes.quote(dto, user.sub));
  }

  @Post('orders/COD')
  @ApiOperation({ summary: 'Place a COD order from a valid quote and decrement inventory atomically' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique key for this placement request; reusing it with a different body returns 409',
    example: 'checkout-quote-0193e4d4-0b53-7a8b-9f2d-c2a4dcab249f',
  })
  @ApiCreatedResponse({ type: PlacedOrderResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Quote not found'], [409, 'Quote changed, expired, used, or COD limit exceeded'])
  async placeCod(
    @Body() dto: PlaceCodOrderDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: JwtPayload,
  ): Promise<PlacedOrderResponseDto> {
    return toOrderResponse(await this.orders.placeCod(dto, idempotencyKey, user.sub));
  }
}
