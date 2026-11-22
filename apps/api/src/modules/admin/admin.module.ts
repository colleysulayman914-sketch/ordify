import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessesModule } from '../businesses/businesses.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [AuthModule, BusinessesModule],
  controllers: [AdminController],
})
export class AdminModule {}
