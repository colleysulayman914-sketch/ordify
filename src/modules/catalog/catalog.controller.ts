import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { BusinessRole } from '../../generated/prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActiveSubscriptionGuard } from '../subscriptions/active-subscription.guard';
import { CatalogService } from './catalog.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('businesses/:businessId/categories')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Post()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.catalog.create(businessId, dto);
  }

  @Get()
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF, BusinessRole.DRIVER)
  list(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.catalog.list(businessId);
  }

  @Get(':categoryId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF, BusinessRole.DRIVER)
  get(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.catalog.get(businessId, categoryId);
  }

  @Patch(':categoryId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.catalog.update(businessId, categoryId, dto);
  }

  @Delete(':categoryId')
  @Roles(BusinessRole.OWNER)
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.catalog.remove(businessId, categoryId);
  }
}
