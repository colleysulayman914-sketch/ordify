import type { DefaultJobOptions } from 'bullmq';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/** Placeholder queue for boot verification until domain queues land. */
export const SYSTEM_QUEUE = 'system';
export const SYSTEM_PING_JOB = 'system.ping';

export const WHATSAPP_QUEUE = 'whatsapp';
export const WHATSAPP_REPLY_JOB = 'whatsapp.reply';

export const PAYMENTS_QUEUE = 'payments';
export const PAYMENTS_EXPIRE_JOB = 'payments.expire';

export const SUBSCRIPTIONS_QUEUE = 'subscriptions';
export const SUBSCRIPTIONS_EXPIRE_JOB = 'subscriptions.expire';

export const BASE_JOB_OPTIONS = {
  attempts: 5,
  backoff: {
    type: 'exponential',
    delay: 2_000,
  },
  removeOnComplete: {
    age: 7 * 24 * 60 * 60,
    count: 1_000,
  },
  removeOnFail: {
    age: 30 * 24 * 60 * 60,
  },
} as const satisfies DefaultJobOptions;
