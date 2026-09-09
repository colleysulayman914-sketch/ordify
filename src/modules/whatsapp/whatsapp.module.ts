import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { QueueModule, registerQueue, WHATSAPP_QUEUE } from '../../common/queue';
import { CustomersModule } from '../customers/customers.module';
import { WhatsAppClient } from './whatsapp.client';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppProcessor } from './whatsapp.processor';
import { WhatsAppService } from './whatsapp.service';

@Module({
  imports: [
    PrismaModule,
    CustomersModule,
    QueueModule,
    registerQueue(WHATSAPP_QUEUE),
  ],
  controllers: [WhatsAppController],
  providers: [WhatsAppService, WhatsAppClient, WhatsAppProcessor],
  exports: [WhatsAppService, WhatsAppClient],
})
export class WhatsAppModule {}
