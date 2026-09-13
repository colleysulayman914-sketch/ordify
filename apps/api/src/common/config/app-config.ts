import type { z } from 'zod';
import { envSchema, type AppConfig } from './env.schema';

export const APP_CONFIG = Symbol('APP_CONFIG');

export type { AppConfig };

export class ConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

export function parseEnv(source: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(source);

  if (result.success) {
    return result.data;
  }

  throw new ConfigValidationError(formatIssues(result.error));
}

function formatIssues(error: z.ZodError): string {
  const lines = error.issues.map((issue) => {
    const name = issue.path.join('.') || '(root)';
    return `  - ${name}: ${issue.message}`;
  });

  return [
    `Environment validation failed (${lines.length} problem${lines.length === 1 ? '' : 's'}):`,
    ...lines,
    '',
    'Copy apps/api/.env.example to apps/api/.env and fill in the values it lists. The app refuses',
    'to start rather than boot with a missing or malformed variable.',
  ].join('\n');
}
