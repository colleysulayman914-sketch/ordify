import {
  Body,
  Controller,
  Get,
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
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { InventoryService } from './inventory.service';

@Controller('businesses/:businessId/products/:productId/inventory')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  get(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.inventory.getByProduct(businessId, productId);
  }

  @Post('adjust')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  adjust(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventory.adjust(businessId, productId, dto);
  }
}
