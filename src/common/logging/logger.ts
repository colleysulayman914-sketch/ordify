import { hostname } from 'node:os';
import {
  pino,
  stdTimeFunctions,
  type DestinationStream,
  type Logger,
  type LoggerOptions,
} from 'pino';
import type { AppConfig } from '../config';
import { currentLogContext } from './log-context';
import { redactLogObject, redactionCensor, redactionPaths } from './redaction';

export const LOGGER = Symbol('LOGGER');

export function createLogger(
  config: AppConfig,
  destination?: DestinationStream,
): Logger {
  const options: LoggerOptions = {
    level: config.LOG_LEVEL,
    base: { env: config.NODE_ENV, pid: process.pid, hostname: hostname() },
    timestamp: stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
      log: redactLogObject,
    },
    redact: { paths: redactionPaths(), censor: redactionCensor },
    mixin: () => {
      const context = currentLogContext();
      return context === undefined
        ? {}
        : { correlationId: context.correlationId };
    },
    ...(destination === undefined && config.NODE_ENV === 'development'
      ? { transport: PRETTY_TRANSPORT }
      : {}),
  };

  return destination === undefined ? pino(options) : pino(options, destination);
}

const PRETTY_TRANSPORT = {
  target: 'pino-pretty',
  options: {
    colorize: true,
    translateTime: 'HH:MM:ss.l',
    ignore: 'pid,hostname,env,context',
    messageFormat: '{if context}[{context}] {end}{msg}',
  },
} as const;
