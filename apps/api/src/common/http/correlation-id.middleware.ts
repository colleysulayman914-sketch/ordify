import type { NextFunction, Request, Response } from 'express';
import { newId } from '../ids';
import { runWithLogContext } from '../logging';

export const CORRELATION_HEADER = 'x-request-id';
export const CORRELATION_HEADER_ALT = 'x-correlation-id';

const ACCEPTABLE_ID = /^[A-Za-z0-9._:-]{8,128}$/;

export function correlationIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const correlationId = inboundId(request) ?? newId();
  response.setHeader(CORRELATION_HEADER, correlationId);

  runWithLogContext({ correlationId }, () => {
    next();
  });
}

function inboundId(request: Request): string | undefined {
  for (const header of [CORRELATION_HEADER, CORRELATION_HEADER_ALT]) {
    const value = request.headers[header];
    if (typeof value === 'string' && ACCEPTABLE_ID.test(value)) {
      return value;
    }
  }
  return undefined;
}
