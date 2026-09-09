import type { LoggerService } from '@nestjs/common';
import type { Logger } from 'pino';

export const NEST_LOGGER = Symbol('NEST_LOGGER');

export class NestPinoLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, ...params: unknown[]): void {
    this.write('info', message, params);
  }

  error(message: unknown, ...params: unknown[]): void {
    this.write('error', message, params);
  }

  warn(message: unknown, ...params: unknown[]): void {
    this.write('warn', message, params);
  }

  debug(message: unknown, ...params: unknown[]): void {
    this.write('debug', message, params);
  }

  verbose(message: unknown, ...params: unknown[]): void {
    this.write('trace', message, params);
  }

  fatal(message: unknown, ...params: unknown[]): void {
    this.write('fatal', message, params);
  }

  forContext(context: string): NestPinoLogger {
    return new NestPinoLogger(this.logger.child({ context }));
  }

  private write(level: PinoLevel, message: unknown, params: unknown[]): void {
    const { context, stack } = interpret(params);

    const bindings: Record<string, unknown> = {};
    if (context !== undefined) {
      bindings.context = context;
    }
    if (stack !== undefined) {
      bindings.stack = stack;
    }

    if (message instanceof Error) {
      this.logger[level]({ ...bindings, err: message }, message.message);
      return;
    }

    if (typeof message === 'string') {
      this.logger[level](bindings, message);
      return;
    }

    this.logger[level]({ ...bindings, message });
  }
}

type PinoLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

function interpret(params: unknown[]): {
  context?: string;
  stack?: string;
} {
  const strings = params.filter((param) => typeof param === 'string');

  if (strings.length === 0) {
    return {};
  }

  const last = strings[strings.length - 1] as string;

  if (isStackTrace(last)) {
    return { stack: last };
  }

  const preceding = strings[strings.length - 2];

  return preceding === undefined
    ? { context: last }
    : { context: last, stack: preceding };
}

function isStackTrace(value: string): boolean {
  return /\n\s*at\s/.test(value);
}
