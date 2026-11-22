import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma';
import {
  QueueModule,
  registerQueue,
  SUBSCRIPTIONS_QUEUE,
} from '../../common/queue';
import { ModemClient } from '../payments/modem.client';
import { ActiveSubscriptionGuard } from './active-subscription.guard';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsProcessor } from './subscriptions.processor';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [PrismaModule, QueueModule, registerQueue(SUBSCRIPTIONS_QUEUE)],
  controllers: [SubscriptionsController],
  providers: [
    SubscriptionsService,
    SubscriptionsProcessor,
    ActiveSubscriptionGuard,
    ModemClient,
  ],
  exports: [SubscriptionsService, ActiveSubscriptionGuard],
})
export class SubscriptionsModule {}
