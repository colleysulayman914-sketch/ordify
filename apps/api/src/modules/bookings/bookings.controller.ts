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
  Query,
  UseGuards,
} from '@nestjs/common';
import { BusinessRole } from '../../generated/prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActiveSubscriptionGuard } from '../subscriptions/active-subscription.guard';
import { BookingsService } from './bookings.service';
import {
  CreateServiceDto,
  UpdateBookingSettingsDto,
  UpdateServiceDto,
} from './dto/bookings.dto';

@Controller('businesses/:businessId')
@UseGuards(JwtAuthGuard, ActiveSubscriptionGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('services')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  listServices(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.bookings.listServices(businessId, true);
  }

  @Post('services')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  createService(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateServiceDto,
  ) {
    return this.bookings.createService(businessId, dto);
  }

  @Patch('services/:serviceId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  updateService(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.bookings.updateService(businessId, serviceId, dto);
  }

  @Delete('services/:serviceId')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  removeService(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    return this.bookings.removeService(businessId, serviceId);
  }

  @Get('services/:serviceId/availability')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  availability(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Query('date') date: string,
  ) {
    return this.bookings.availability(businessId, serviceId, date ?? '');
  }

  @Get('booking-settings')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  getSettings(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.bookings.getSettings(businessId);
  }

  @Put('booking-settings')
  @Roles(BusinessRole.OWNER)
  updateSettings(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: UpdateBookingSettingsDto,
  ) {
    return this.bookings.updateSettings(businessId, dto);
  }

  @Get('bookings')
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  listBookings(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('from') from?: string,
  ) {
    return this.bookings.listBookings(businessId, from);
  }

  @Post('bookings/:bookingId/cancel')
  @HttpCode(200)
  @Roles(BusinessRole.OWNER, BusinessRole.STAFF)
  cancel(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.bookings.cancel(businessId, bookingId, 'shop');
  }
}
