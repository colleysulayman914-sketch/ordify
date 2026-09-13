import {
  Catch,
  HttpException,
  HttpStatus,
  Inject,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Logger } from 'pino';
import { isDomainError, type PublicErrorBody } from '../errors';
import { LOGGER } from '../logging';

export const INTERNAL_ERROR: PublicErrorBody = {
  code: 'INTERNAL_ERROR',
  message: 'Something went wrong. Please try again.',
};

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger: Logger;

  constructor(@Inject(LOGGER) logger: Logger) {
    this.logger = logger.child({ context: 'DomainExceptionFilter' });
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const where = { method: request.method, url: request.url };

    if (isDomainError(exception)) {
      this.logger.warn(
        { ...where, code: exception.code, errorContext: exception.context },
        exception.message,
      );
      response.status(exception.httpStatus).json(exception.toPublicJSON());
      return;
    }

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    this.logger.error({ ...where, err: exception }, 'unhandled exception');
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(INTERNAL_ERROR);
  }
}
