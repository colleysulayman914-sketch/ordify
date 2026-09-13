import { InjectQueue } from '@nestjs/bullmq';
import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { QueueEvents, type Queue } from 'bullmq';
import type { Logger } from 'pino';
import { APP_CONFIG, type AppConfig } from '../config';
import { LOGGER } from '../logging';
import {
  correlationIdFromJobData,
  domainContextFromFailure,
  logFailedJob,
} from './queue.error-handler';
import { SYSTEM_QUEUE } from './queue.constants';
import { redisConnectionOptions } from './redis.connection';

@Injectable()
export class QueueFailedListener implements OnModuleInit, OnModuleDestroy {
  private events: QueueEvents | undefined;

  constructor(
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @InjectQueue(SYSTEM_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit(): void {
    this.events = new QueueEvents(SYSTEM_QUEUE, {
      connection: redisConnectionOptions(this.config),
    });

    this.events.on('error', () => undefined);

    this.events.on('failed', (event) => {
      void this.onFailed(event.jobId, event.failedReason);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.events?.close();
  }

  private async onFailed(jobId: string, failedReason: string): Promise<void> {
    const job = await this.queue.getJob(jobId);
    if (job === undefined) {
      return;
    }

    const maxAttempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < maxAttempts) {
      return;
    }

    const error = new Error(failedReason);
    const domainContext = domainContextFromFailure(error);
    const correlationId = correlationIdFromJobData(job.data);

    logFailedJob(this.logger, {
      queue: SYSTEM_QUEUE,
      jobId,
      jobName: job.name,
      attemptsMade: job.attemptsMade,
      error,
      ...(correlationId !== undefined ? { correlationId } : {}),
      ...(domainContext !== undefined ? { domainContext } : {}),
    });
  }
}
