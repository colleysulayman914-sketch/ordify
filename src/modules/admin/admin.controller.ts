import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { BusinessesService } from '../businesses/businesses.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly businesses: BusinessesService) {}

  /** All businesses on the platform (subscribers). */
  @Get('businesses')
  listBusinesses() {
    return this.businesses.listAll();
  }
}
