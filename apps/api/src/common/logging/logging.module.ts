import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { LOGGER, createLogger } from './logger';
import { NEST_LOGGER, NestPinoLogger } from './nest-logger';
import type { Logger } from 'pino';

@Module({
  providers: [
    {
      provide: LOGGER,
      useFactory: (config: AppConfig): Logger => createLogger(config),
      inject: [APP_CONFIG],
    },
    {
      provide: NEST_LOGGER,
      useFactory: (logger: Logger): NestPinoLogger =>
        new NestPinoLogger(logger),
      inject: [LOGGER],
    },
  ],
  exports: [LOGGER, NEST_LOGGER],
})
export class LoggingModule {}
