import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { QueueModule, registerQueue, WHATSAPP_QUEUE } from '../../common/queue';
import { AiModule } from '../ai/ai.module';
import { CustomersModule } from '../customers/customers.module';
import { WhatsAppClient } from './whatsapp.client';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppProcessor } from './whatsapp.processor';
import { WhatsAppService } from './whatsapp.service';

@Module({
  imports: [
    PrismaModule,
    CustomersModule,
    AiModule,
    QueueModule,
    registerQueue(WHATSAPP_QUEUE),
  ],
  controllers: [WhatsAppController],
  providers: [WhatsAppService, WhatsAppClient, WhatsAppProcessor],
  exports: [WhatsAppService, WhatsAppClient],
})
export class WhatsAppModule {}
