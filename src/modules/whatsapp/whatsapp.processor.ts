import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { WHATSAPP_QUEUE, WHATSAPP_REPLY_JOB } from '../../common/queue';
import { WhatsAppService } from './whatsapp.service';
import type { WhatsAppReplyJobData } from './whatsapp.types';

@Processor(WHATSAPP_QUEUE)
export class WhatsAppProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsAppProcessor.name);

  constructor(private readonly whatsapp: WhatsAppService) {
    super();
  }

  async process(job: Job<WhatsAppReplyJobData>): Promise<void> {
    if (job.name !== WHATSAPP_REPLY_JOB) {
      this.logger.warn({ jobName: job.name }, 'Ignoring unknown WhatsApp job');
      return;
    }

    // Skip when the mock path already replied synchronously in the service.
    if (job.data === undefined) {
      return;
    }

    await this.whatsapp.sendStubReply(job.data);
  }
}
