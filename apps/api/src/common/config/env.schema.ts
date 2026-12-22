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

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']),
    PORT: port.default(3000),
    LOG_LEVEL: z
      .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
      .default('info'),

    CORS_ORIGINS: optionalText,
    // Behind a hosting proxy (Render, etc.) set to true so rate limits and logs
    // use the real client IP from X-Forwarded-For instead of the proxy's.
    TRUST_PROXY: optionalWith(
      z.enum(['true', 'false']).transform((value) => value === 'true'),
    ),

    THROTTLE_TTL: z.coerce.number().int().positive().default(60),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),

    DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required.')
      .refine(
        (value) =>
          value.startsWith('postgresql://') || value.startsWith('postgres://'),
        { message: 'DATABASE_URL must be a postgresql:// connection string.' },
      ),

    // Either a connection string (REDIS_URL, e.g. from Render Key Value;
    // rediss:// enables TLS) or host + port (+ password).
    REDIS_URL: optionalWith(
      z
        .string()
        .refine(
          (value) =>
            value.startsWith('redis://') || value.startsWith('rediss://'),
          { message: 'REDIS_URL must start with redis:// or rediss://' },
        ),
    ),
    REDIS_HOST: optionalText,
    REDIS_PORT: optionalWith(port),
    REDIS_PASSWORD: optionalText,

    JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET must be at least 32 characters.'),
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

    // Twilio WhatsApp (e.g. the sandbox), an alternative to our own Meta app.
    // TWILIO_AUTH_TOKEN=test-mock-token skips Twilio HTTP calls (local / CI).
    TWILIO_ACCOUNT_SID: optionalText,
    TWILIO_AUTH_TOKEN: optionalText,
    // The Twilio WhatsApp number, e.g. +14155238886 for the sandbox.
    TWILIO_WHATSAPP_NUMBER: optionalWith(
      z
        .string()
        .regex(
          /^\+?\d{6,15}$/,
          'TWILIO_WHATSAPP_NUMBER must look like +14155238886',
        ),
    ),
    // The exact webhook URL set in Twilio, when it differs from the URL the
    // request reaches us on (used to check Twilio's signature).
    TWILIO_WEBHOOK_URL: optionalWith(z.url()),

    // Vonage Messages API (e.g. its free WhatsApp sandbox), another
    // alternative to our own Meta app. When both are set, the dashboard's
    // sandbox button uses Vonage. VONAGE_API_SECRET=test-mock-token skips
    // Vonage HTTP calls (local / CI).
    VONAGE_API_KEY: optionalText,
    VONAGE_API_SECRET: optionalText,
    // The sandbox's WhatsApp "from" number from the Vonage dashboard.
    VONAGE_WHATSAPP_NUMBER: optionalWith(
      z
        .string()
        .regex(
          /^\+?\d{6,15}$/,
          'VONAGE_WHATSAPP_NUMBER must look like 14157386102',
        ),
    ),
    // Secret added to the inbound webhook URL (?token=...), so only Vonage
    // (which we gave the URL to) can post messages to us.
    VONAGE_WEBHOOK_TOKEN: optionalWith(
      z.string().min(16, 'VONAGE_WEBHOOK_TOKEN must be at least 16 characters'),
    ),
    // Sandbox by default; https://api.nexmo.com/v1/messages for production.
    VONAGE_MESSAGES_URL: z
      .url()
      .default('https://messages-sandbox.nexmo.com/v1/messages'),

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

    // Keep-alive: free hosting (Render) sleeps after ~15 idle minutes. While
    // awake, the API pings its own public URL so it never goes idle.
    // Render sets RENDER_EXTERNAL_URL automatically; KEEP_ALIVE_URL overrides
    // the full URL to ping. Set KEEP_ALIVE_ENABLED=false to turn it off.
    RENDER_EXTERNAL_URL: optionalWith(z.url()),
    KEEP_ALIVE_URL: optionalWith(z.url()),
    KEEP_ALIVE_ENABLED: optionalWith(
      z.enum(['true', 'false']).transform((value) => value === 'true'),
    ),
    KEEP_ALIVE_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .min(1)
      .max(60)
      .default(14),
  })
  .superRefine((env, ctx) => {
    if (env.REDIS_URL !== undefined) return;
    if (env.REDIS_HOST === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['REDIS_HOST'],
        message: 'Set REDIS_URL, or REDIS_HOST and REDIS_PORT.',
      });
    }
    if (env.REDIS_PORT === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['REDIS_PORT'],
        message: 'Set REDIS_URL, or REDIS_HOST and REDIS_PORT.',
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;
