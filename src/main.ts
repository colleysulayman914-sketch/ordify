// FIRST, above everything. Pins the process to UTC before any other import runs.
import './common/time/enforce-utc';

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureHttpEdge } from './common/http';
import { APP_CONFIG, logStartupBanner, type AppConfig } from './common/config';
import { NEST_LOGGER, type NestPinoLogger } from './common/logging';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = app.get<NestPinoLogger>(NEST_LOGGER);

  logStartupBanner(config, logger.forContext('Bootstrap'));
  app.useLogger(logger);

  configureHttpEdge(app, config);

  await app.listen(config.PORT);
}

void bootstrap();
