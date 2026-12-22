import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { BusinessRole, PlatformRole } from '../../generated/prisma/client';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BusinessesService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import {
  RequestWhatsAppCodeDto,
  SetWhatsAppNumberDto,
  VerifyWhatsAppCodeDto,
} from './dto/whatsapp-connection.dto';
import { WhatsAppConnectionService } from './whatsapp-connection.service';

@Controller('businesses')
@UseGuards(JwtAuthGuard)
export class BusinessesController {
  constructor(
    private readonly businesses: BusinessesService,
    private readonly whatsapp: WhatsAppConnectionService,
  ) {}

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

  @Get(':businessId/whatsapp')
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  getWhatsApp(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.whatsapp.get(businessId);
  }

  @Put(':businessId/whatsapp/number')
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  setWhatsAppNumber(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: SetWhatsAppNumberDto,
  ) {
    return this.whatsapp.setNumber(businessId, dto);
  }

  @Post(':businessId/whatsapp/request-code')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  requestWhatsAppCode(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: RequestWhatsAppCodeDto,
  ) {
    return this.whatsapp.requestCode(businessId, dto.method);
  }

  @Post(':businessId/whatsapp/twilio-sandbox')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  useTwilioSandbox(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.whatsapp.useTwilioSandbox(businessId);
  }

  @Delete(':businessId/whatsapp/twilio-sandbox')
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  stopTwilioSandbox(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.whatsapp.stopTwilioSandbox(businessId);
  }

  @Post(':businessId/whatsapp/verify-code')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @UseGuards(RolesGuard)
  @Roles(BusinessRole.OWNER)
  verifyWhatsAppCode(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: VerifyWhatsAppCodeDto,
  ) {
    return this.whatsapp.verifyCode(businessId, dto.code);
  }
}
