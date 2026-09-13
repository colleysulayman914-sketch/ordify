import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BusinessRole } from '../../generated/prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActiveSubscriptionGuard } from '../subscriptions/active-subscription.guard';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Controller('businesses/:businessId/cart')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
@Roles(BusinessRole.OWNER, BusinessRole.STAFF)
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  get(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.cart.get(businessId, customerId);
  }

  @Post('items')
  addItem(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cart.addItem(businessId, dto);
  }

  @Patch('items/:productId')
  updateItem(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cart.updateItem(businessId, productId, dto);
  }

  @Delete('items/:productId')
  removeItem(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.cart.removeItem(businessId, customerId, productId);
  }

  @Delete()
  clear(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.cart.clear(businessId, customerId);
  }
}
