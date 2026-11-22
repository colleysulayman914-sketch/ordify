import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { BusinessRole, PlatformRole } from '../../generated/prisma/client';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BusinessesService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

@Controller('businesses')
@UseGuards(JwtAuthGuard)
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBusinessDto) {
    return this.businesses.create(user.userId, dto);
  }

  @Get()
  listMine(@CurrentUser() user: AuthUser) {
    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      return this.businesses.listAll();
    }
    return this.businesses.listMine(user.userId);
  }

  @Get(':businessId')
  getById(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.businesses.getById(user.userId, businessId, user.platformRole);
  }

  @Patch(':businessId')
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businesses.update(businessId, dto);
  }
}
