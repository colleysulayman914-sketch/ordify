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
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Controller('businesses/:businessId/products')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.products.create(businessId, dto);
  }

  @Get()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF, BusinessRole.DRIVER)
  list(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListProductsQueryDto,
  ) {
    return this.products.list(businessId, query);
  }

  @Get(':productId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF, BusinessRole.DRIVER)
  get(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.products.get(businessId, productId);
  }

  @Patch(':productId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(businessId, productId, dto);
  }

  @Delete(':productId')
  @Roles(BusinessRole.OWNER)
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.products.remove(businessId, productId);
  }
}
