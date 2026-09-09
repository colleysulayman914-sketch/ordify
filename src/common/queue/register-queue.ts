import { BullModule } from '@nestjs/bullmq';
import { BASE_JOB_OPTIONS } from './queue.constants';

/** Register a BullMQ queue with house default job options. */
export function registerQueue(name: string) {
  return BullModule.registerQueue({
    name,
    defaultJobOptions: BASE_JOB_OPTIONS,
  });
}
