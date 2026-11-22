import { v7 as uuidv7 } from 'uuid';

/**
 * Every entity id in this system is a UUIDv7.
 *
 * Generated in the application, never by the database: money-moving and
 * order paths often need the id before the insert.
 */
export function newId(): string {
  return uuidv7();
}

export type Id<Brand extends string> = string & { readonly __idBrand: Brand };

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidV7(value: unknown): value is string {
  return typeof value === 'string' && UUID_V7.test(value);
}

export function idCreatedAt(id: string): Date {
  if (!UUID_V7.test(id)) {
    throw new IdError(`"${id}" is not a UUIDv7, so it carries no timestamp.`);
  }

  const milliseconds = Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
  return new Date(milliseconds);
}

export class IdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IdError';
  }
}
