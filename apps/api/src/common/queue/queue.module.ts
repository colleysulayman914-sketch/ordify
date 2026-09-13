import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { LoggingModule } from '../logging';
import { QueueFailedListener } from './queue-failed.listener';
import {
  BASE_JOB_OPTIONS,
  REDIS_CLIENT,
  SYSTEM_QUEUE,
} from './queue.constants';
import { createRedisClient, redisConnectionOptions } from './redis.connection';
import { RedisService } from './redis.service';
import { registerQueue } from './register-queue';

/**
 * BullMQ root + Redis boot PING. Not `@Global()` — modules that enqueue import
 * QueueModule explicitly.
 */
@Module({
  imports: [
    LoggingModule,
    BullModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        connection: redisConnectionOptions(config),
        defaultJobOptions: BASE_JOB_OPTIONS,
      }),
    }),
    registerQueue(SYSTEM_QUEUE),
  ],
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createRedisClient(config),
    },
    RedisService,
    QueueFailedListener,
  ],
  exports: [BullModule, RedisService],
})
export class QueueModule {}
