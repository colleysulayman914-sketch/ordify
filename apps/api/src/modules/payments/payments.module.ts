import { forwardRef, Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import { PAYMENTS_QUEUE, QueueModule, registerQueue } from '../../common/queue';
import { InventoryModule } from '../inventory/inventory.module';
import { WhatsAppClientModule } from '../whatsapp/whatsapp-client.module';
import { PaymentsController } from './payments.controller';
import { PaymentsProcessor } from './payments.processor';
import { PaymentsService } from './payments.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WaveClient } from './wave.client';

@Module({
  imports: [
    PrismaModule,
    InventoryModule,
    WhatsAppClientModule,
    QueueModule,
    registerQueue(PAYMENTS_QUEUE),
    forwardRef(() => SubscriptionsModule),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, WaveClient, PaymentsProcessor],
  exports: [PaymentsService, WaveClient],
})
export class PaymentsModule {}
