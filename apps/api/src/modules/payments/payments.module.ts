import { forwardRef, Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { PAYMENTS_QUEUE, QueueModule, registerQueue } from '../../common/queue';
import { InventoryModule } from '../inventory/inventory.module';
import { WhatsAppClientModule } from '../whatsapp/whatsapp-client.module';
import { ModemClient } from './modem.client';
import { PaymentsController } from './payments.controller';
import { PaymentsProcessor } from './payments.processor';
import { PaymentsPublicController } from './payments-public.controller';
import { PaymentsService } from './payments.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';

@Module({
  imports: [
    PrismaModule,
    InventoryModule,
    WhatsAppClientModule,
    QueueModule,
    registerQueue(PAYMENTS_QUEUE),
    forwardRef(() => SubscriptionsModule),
  ],
  controllers: [PaymentsController, PaymentsPublicController],
  providers: [PaymentsService, ModemClient, PaymentsProcessor],
  exports: [PaymentsService, ModemClient],
})
export class PaymentsModule {}
