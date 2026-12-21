import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { CartService } from '#src/modules/cart/services/cart.service.js';
import { CartResponseDto } from '#src/modules/cart/storefront/dto/cart-response.dto.js';
import { AddCartItemDto, UpdateCartItemDto } from '#src/modules/cart/storefront/dto/cart.dto.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

/** Giỏ hàng chỉ cho Khách hàng đã đăng nhập (BR-CRT-01, ADR 0027); không có giỏ vãng lai. */
@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(private readonly service: CartService) {}

  @Get('me')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Get the signed-in Customer cart' })
  @ApiOkResponse({ type: CartResponseDto })
  @ApiErrorResponses(401, 403)
  getCustomer(@CurrentUser() user: JwtPayload) {
    return this.service.getCustomerCart(user.sub);
  }

  @Post('me/items')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Add a variant to the signed-in Customer cart' })
  @ApiCreatedResponse({ type: CartResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Active variant not found'], [409, 'Variant out of stock or cart quantity capped'])
  addCustomer(@CurrentUser() user: JwtPayload, @Body() dto: AddCartItemDto) {
    return this.service.addCustomerItem(user.sub, dto.variantId, dto.quantity);
  }

  @Patch('me/items/:itemId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Update a signed-in Customer cart item quantity' })
  @ApiOkResponse({ type: CartResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Cart item not found'], [409, 'Variant out of stock or cart quantity capped'])
  updateCustomer(@CurrentUser() user: JwtPayload, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: UpdateCartItemDto) {
    return this.service.updateCustomerItem(user.sub, itemId, dto.quantity);
  }

  @Delete('me/items/:itemId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Remove a signed-in Customer cart item' })
  @ApiOkResponse({ type: CartResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Cart item not found'])
  deleteCustomer(@CurrentUser() user: JwtPayload, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.service.deleteCustomerItem(user.sub, itemId);
  }
}
