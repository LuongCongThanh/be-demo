import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CartMergeService } from '#src/modules/cart/application/cart-merge.service.js';
import { CartService } from '#src/modules/cart/application/cart.service.js';
import {
  ApiOptionalCartSession,
  ApiRequiredCartSession,
  CART_SESSION_HEADER,
} from '#src/modules/cart/storefront/controllers/cart-session.decorator.js';
import { CartMergeResponseDto, CartResponseDto } from '#src/modules/cart/storefront/dto/cart-response.dto.js';
import { AddCartItemDto, UpdateCartItemDto } from '#src/modules/cart/storefront/dto/cart.dto.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(
    private readonly service: CartService,
    private readonly mergeService: CartMergeService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get or create a guest cart' })
  @ApiOptionalCartSession()
  @ApiOkResponse({ type: CartResponseDto })
  getGuest(@Req() request: Request) {
    return this.service.getGuestCart(this.sessionId(request));
  }

  @Post('items')
  @ApiOperation({ summary: 'Add a variant to a guest cart' })
  @ApiOptionalCartSession()
  @ApiCreatedResponse({ type: CartResponseDto })
  addGuest(@Req() request: Request, @Body() dto: AddCartItemDto) {
    return this.service.addGuestItem(this.sessionId(request), dto.variantId, dto.quantity);
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Update a guest cart item quantity' })
  @ApiOptionalCartSession()
  @ApiOkResponse({ type: CartResponseDto })
  updateGuest(@Req() request: Request, @Param('itemId') itemId: string, @Body() dto: UpdateCartItemDto) {
    return this.service.updateGuestItem(this.sessionId(request), itemId, dto.quantity);
  }

  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Remove a guest cart item' })
  @ApiOptionalCartSession()
  @ApiOkResponse({ type: CartResponseDto })
  deleteGuest(@Req() request: Request, @Param('itemId') itemId: string) {
    return this.service.deleteGuestItem(this.sessionId(request), itemId);
  }

  @Post('merge')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Merge a guest cart into the signed-in Customer cart' })
  @ApiRequiredCartSession()
  @ApiCreatedResponse({
    type: CartMergeResponseDto,
    description: 'The signed-in Customer cart after the merge, with a warning per capped or unavailable line',
  })
  merge(@CurrentUser() user: JwtPayload, @Req() request: Request) {
    const sessionId = this.sessionId(request);
    if (!sessionId) throw new BadRequestException(`${CART_SESSION_HEADER} is required`);
    return this.mergeService.mergeGuestCart(user.sub, sessionId);
  }

  @Get('me')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Get the signed-in Customer cart' })
  @ApiOkResponse({ type: CartResponseDto })
  getCustomer(@CurrentUser() user: JwtPayload) {
    return this.service.getCustomerCart(user.sub);
  }

  @Post('me/items')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Add a variant to the signed-in Customer cart' })
  @ApiCreatedResponse({ type: CartResponseDto })
  addCustomer(@CurrentUser() user: JwtPayload, @Body() dto: AddCartItemDto) {
    return this.service.addCustomerItem(user.sub, dto.variantId, dto.quantity);
  }

  @Patch('me/items/:itemId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Update a signed-in Customer cart item quantity' })
  @ApiOkResponse({ type: CartResponseDto })
  updateCustomer(@CurrentUser() user: JwtPayload, @Param('itemId') itemId: string, @Body() dto: UpdateCartItemDto) {
    return this.service.updateCustomerItem(user.sub, itemId, dto.quantity);
  }

  @Delete('me/items/:itemId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Remove a signed-in Customer cart item' })
  @ApiOkResponse({ type: CartResponseDto })
  deleteCustomer(@CurrentUser() user: JwtPayload, @Param('itemId') itemId: string) {
    return this.service.deleteCustomerItem(user.sub, itemId);
  }

  private sessionId(request: Request): string | undefined {
    const value = request.headers[CART_SESSION_HEADER.toLowerCase()];
    return Array.isArray(value) ? value[0] : value;
  }
}
