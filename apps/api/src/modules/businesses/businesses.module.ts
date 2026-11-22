import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { AuthModule } from '../auth/auth.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WhatsAppClientModule } from '../whatsapp/whatsapp-client.module';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { WhatsAppConnectionService } from './whatsapp-connection.service';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    SubscriptionsModule,
    WhatsAppClientModule,
  ],
  controllers: [BusinessesController],
  providers: [BusinessesService, WhatsAppConnectionService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
