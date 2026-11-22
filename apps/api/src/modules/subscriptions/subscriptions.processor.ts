import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import {
  SUBSCRIPTIONS_EXPIRE_JOB,
  SUBSCRIPTIONS_QUEUE,
} from '../../common/queue';
import { SubscriptionsService } from './subscriptions.service';

@Processor(SUBSCRIPTIONS_QUEUE)
export class SubscriptionsProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionsProcessor.name);

  constructor(
    private readonly subscriptions: SubscriptionsService,
    @InjectQueue(SUBSCRIPTIONS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.add(
      SUBSCRIPTIONS_EXPIRE_JOB,
      {},
      {
        repeat: { every: 60_000 },
        jobId: 'subscriptions-expire-repeat',
      },
    );
  }

  async process(job: Job): Promise<void> {
    if (job.name !== SUBSCRIPTIONS_EXPIRE_JOB) {
      this.logger.warn(
        { jobName: job.name },
        'Ignoring unknown subscriptions job',
      );
      return;
    }

    const count = await this.subscriptions.expireDueSubscriptions();
    if (count > 0) {
      this.logger.log({ count }, 'Expired overdue platform subscriptions');
    }
  }
}
