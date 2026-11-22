import { z } from 'zod';

/**
 * Environment schema. Validated at boot; the process refuses to start if a
 * required variable is missing or malformed.
 *
 * Empty string is treated as absent (`FOO=` from `.env.example`).
 */

function optionalWith<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    schema.optional(),
  );
}

const optionalText = optionalWith(z.string());
const port = z.coerce.number().int().min(1).max(65_535);

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']),
  PORT: port.default(3000),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),

  CORS_ORIGINS: optionalText,

  THROTTLE_TTL: z.coerce.number().int().positive().default(60),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),

  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required.')
    .refine((value) => value.startsWith('postgresql://'), {
      message: 'DATABASE_URL must be a postgresql:// connection string.',
    }),

  REDIS_HOST: z.string().min(1, 'REDIS_HOST is required.'),
  REDIS_PORT: port,
  REDIS_PASSWORD: optionalText,

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters.'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  JWT_REFRESH_SECRET: optionalWith(z.string().min(32)),
  JWT_REFRESH_EXPIRES_IN: optionalText,

  WHATSAPP_VERIFY_TOKEN: optionalText,
  WHATSAPP_APP_SECRET: optionalText,
  WHATSAPP_ACCESS_TOKEN: optionalText,
  WHATSAPP_API_VERSION: z.string().min(1).default('v21.0'),
  // Ordify's WhatsApp Business Account: shop numbers are added and registered here.
  WHATSAPP_BUSINESS_ACCOUNT_ID: optionalText,
  // 6-digit two-step PIN Meta requires when registering a number.
  WHATSAPP_TWO_STEP_PIN: optionalWith(
    z.string().regex(/^\d{6}$/, 'WHATSAPP_TWO_STEP_PIN must be 6 digits'),
  ),

  // AI — mock by default; set AI_PROVIDER=anthropic + ANTHROPIC_API_KEY for Claude.
  AI_PROVIDER: z.enum(['mock', 'anthropic']).default('mock'),
  AI_MAX_TOOL_ROUNDS: z.coerce.number().int().positive().default(5),
  ANTHROPIC_API_KEY: optionalText,
  ANTHROPIC_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  ANTHROPIC_EFFORT: z.enum(['low', 'medium', 'high']).default('low'),

  // Modem Pay — mock when MODEM_SECRET_KEY=test-mock-token. Amounts are dalasis.
  MODEM_SECRET_KEY: optionalText,
  MODEM_WEBHOOK_SECRET: optionalText,
  MODEM_API_BASE_URL: z.string().min(1).default('https://api.modempay.com'),
  WEB_APP_URL: z.string().min(1).default('http://localhost:3001'),
  PAYMENT_SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(30),

  SUBSCRIPTION_PRICE_CENTS: z.coerce.number().int().positive().default(99900),
  SUBSCRIPTION_ANNUAL_PRICE_CENTS: z.coerce
    .number()
    .int()
    .positive()
    .default(1198800),
  SUBSCRIPTION_CURRENCY: z.string().length(3).default('GMD'),
  SUBSCRIPTION_TRIAL_DAYS: z.coerce.number().int().positive().default(7),
  SUBSCRIPTION_PERIOD_DAYS: z.coerce.number().int().positive().default(30),
  SUBSCRIPTION_ANNUAL_PERIOD_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(365),
  SUBSCRIPTION_CHECKOUT_TTL_MINUTES: z.coerce
    .number()
    .int()
    .positive()
    .default(60),

  SENTRY_DSN: optionalWith(z.url()),
});

export type AppConfig = z.infer<typeof envSchema>;
