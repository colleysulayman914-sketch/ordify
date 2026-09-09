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
import { CustomersService } from './customers.service';
import { UpsertCustomerDto } from './dto/upsert-customer.dto';

@Controller('businesses/:businessId/customers')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Post('upsert')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  upsert(
    @Param('businessId', ParseUUIDPipe) _businessId: string,
    @Body() dto: UpsertCustomerDto,
  ) {
    return this.customers.upsertByPhone(dto);
  }
}
