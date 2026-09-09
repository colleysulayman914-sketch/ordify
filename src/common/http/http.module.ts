import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from '../config';
import { LoggingModule } from '../logging';
import { DomainExceptionFilter } from './domain-exception.filter';

@Module({
  imports: [
    LoggingModule,
    ThrottlerModule.forRootAsync({
      imports: [],
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          {
            ttl: config.THROTTLE_TTL * 1000,
            limit: config.THROTTLE_LIMIT,
          },
        ],
      }),
    }),
  ],
  providers: [
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class HttpModule {}
