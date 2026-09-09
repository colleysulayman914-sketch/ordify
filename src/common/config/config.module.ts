import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { APP_CONFIG, parseEnv } from './app-config';

/**
 * Only @Global() module in the graph. Validates env once and injects typed
 * APP_CONFIG. Everything else is imported explicitly so "who uses X?" stays
 * readable from imports.
 */
@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      envFilePath: '.env',
      cache: true,
    }),
  ],
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => parseEnv(process.env),
    },
  ],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
