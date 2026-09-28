import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  BillingInterval,
  BusinessRole,
  PlatformRole,
} from '../../generated/prisma/client';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SubscriptionCheckoutDto } from './dto/subscription-checkout.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller('businesses/:businessId/subscription')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  getStatus(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      return this.subscriptions.platformAdminSummary();
    }
    return this.subscriptions.getStatus(businessId);
  }

  @Post('checkout')
  @Roles(BusinessRole.OWNER)
  checkout(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: SubscriptionCheckoutDto,
  ) {
    return this.subscriptions.createCheckout(
      businessId,
      dto.interval ?? BillingInterval.MONTHLY,
      dto.network,
      dto.accountNumber,
    );
  }
}
