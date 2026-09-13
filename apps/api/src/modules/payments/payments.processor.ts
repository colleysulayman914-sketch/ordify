import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import { PAYMENTS_EXPIRE_JOB, PAYMENTS_QUEUE } from '../../common/queue';
import { PaymentsService } from './payments.service';

@Processor(PAYMENTS_QUEUE)
export class PaymentsProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(PaymentsProcessor.name);

  constructor(
    private readonly payments: PaymentsService,
    @InjectQueue(PAYMENTS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    // Repeatable sweep for expired pending sessions (FR-13).
    await this.queue.add(
      PAYMENTS_EXPIRE_JOB,
      {},
      {
        repeat: { every: 60_000 },
        jobId: 'payments-expire-repeat',
      },
    );
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PAYMENTS_EXPIRE_JOB) {
      this.logger.warn({ jobName: job.name }, 'Ignoring unknown payments job');
      return;
    }

    const count = await this.payments.expireDuePayments();
    if (count > 0) {
      this.logger.log({ count }, 'Expired overdue payment sessions');
    }
  }
}
