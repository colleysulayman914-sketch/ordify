import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { BusinessRole } from '../../generated/prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActiveSubscriptionGuard } from '../subscriptions/active-subscription.guard';
import { CheckoutDto } from './dto/checkout.dto';
import { OrdersService } from './orders.service';

@Controller('businesses/:businessId/orders')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  checkout(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CheckoutDto,
  ) {
    return this.orders.checkout(businessId, dto);
  }
}
