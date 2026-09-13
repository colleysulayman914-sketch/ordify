import { DomainError } from './domain-error';

/**
 * Shared modelled failures. Feature modules add their own subclasses as
 * roadmaps land — this file only holds cross-cutting outcomes.
 */

/** The requested resource does not exist (or is not visible to this caller). */
export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
  readonly httpStatus = 404;

  constructor(context: { resource: string; id?: string }) {
    super('The requested resource was not found.', {
      context,
      ...(context.id !== undefined
        ? { details: { resource: context.resource, id: context.id } }
        : { details: { resource: context.resource } }),
    });
  }
}

/** The request is well-formed but conflicts with current state. */
export class ConflictError extends DomainError {
  readonly code = 'CONFLICT';
  readonly httpStatus = 409;

  constructor(message: string, context: Record<string, unknown> = {}) {
    super(message, { context });
  }
}
