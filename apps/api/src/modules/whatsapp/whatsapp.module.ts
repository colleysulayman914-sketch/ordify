import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { QueueModule, registerQueue, WHATSAPP_QUEUE } from '../../common/queue';
import { AiModule } from '../ai/ai.module';
import { CustomersModule } from '../customers/customers.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WhatsAppClientModule } from './whatsapp-client.module';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppProcessor } from './whatsapp.processor';
import { WhatsAppService } from './whatsapp.service';

@Module({
  imports: [
    PrismaModule,
    CustomersModule,
    SubscriptionsModule,
    AiModule,
    WhatsAppClientModule,
    QueueModule,
    registerQueue(WHATSAPP_QUEUE),
  ],
  controllers: [WhatsAppController],
  providers: [WhatsAppService, WhatsAppProcessor],
  exports: [WhatsAppService, WhatsAppClientModule],
})
export class WhatsAppModule {}
