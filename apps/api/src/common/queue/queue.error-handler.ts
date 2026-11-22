import { UnrecoverableError } from 'bullmq';
import type { Logger } from 'pino';
import { isDomainError } from '../errors';

export type ClassifiedJobError = UnrecoverableError & {
  domainContext?: Readonly<Record<string, unknown>>;
};

export function classifyJobError(error: unknown): unknown {
  if (isDomainError(error)) {
    const unrecoverable = new UnrecoverableError(
      error.message,
    ) as ClassifiedJobError;
    unrecoverable.domainContext = error.context;
    return unrecoverable;
  }
  return error;
}

export interface FailedJobLogContext {
  queue: string;
  jobId: string;
  jobName: string;
  attemptsMade: number;
  correlationId?: string;
  error: Error;
  domainContext?: Readonly<Record<string, unknown>>;
}

export function logFailedJob(
  logger: Logger,
  context: FailedJobLogContext,
): void {
  logger.error(
    {
      queue: context.queue,
      jobId: context.jobId,
      jobName: context.jobName,
      attemptsMade: context.attemptsMade,
      ...(context.correlationId !== undefined
        ? { correlationId: context.correlationId }
        : {}),
      ...(context.domainContext !== undefined
        ? { domainContext: context.domainContext }
        : {}),
      err: context.error,
    },
    'queue job failed permanently',
  );
}

export function correlationIdFromJobData(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) {
    return undefined;
  }
  const value = (data as Record<string, unknown>)['correlationId'];
  return typeof value === 'string' ? value : undefined;
}

export function domainContextFromFailure(
  error: Error,
): Readonly<Record<string, unknown>> | undefined {
  return (error as ClassifiedJobError).domainContext;
}
