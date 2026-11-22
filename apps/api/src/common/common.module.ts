import { Module } from '@nestjs/common';
import { CLOCK, SystemClock } from './time';

/**
 * Cross-cutting primitives. Not a ninth domain — must not import src/modules/.
 * Not `@Global()`: modules import CommonModule explicitly.
 */
@Module({
  providers: [{ provide: CLOCK, useValue: new SystemClock() }],
  exports: [CLOCK],
})
export class CommonModule {}
