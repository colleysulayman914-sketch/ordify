export const REDACTED = '[Redacted]';
export const TOO_DEEP = '[Redacted: too deep]';
export const CIRCULAR = '[Circular]';

const MAX_DEPTH = 8;

const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'otp',
  'otpcode',
  'smscode',
  'verificationcode',
  'onetimecode',
  'privatekey',
  'authorization',
  'cookie',
  'setcookie',
  'signature',
  'pin',
]);

const SENSITIVE_SUFFIXES: readonly string[] = [
  'secret',
  'token',
  'password',
  'passphrase',
  'privatekey',
  'apikey',
  'credential',
];

const PHONE_KEYS: ReadonlySet<string> = new Set([
  'phone',
  'phonenumber',
  'msisdn',
  'mobile',
  'mobilenumber',
]);

function normalize(key: string): string {
  return key.toLowerCase().replace(/[_-]/g, '');
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalize(key);
  return (
    SENSITIVE_KEYS.has(normalized) ||
    SENSITIVE_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  );
}

export function isPhoneKey(key: string): boolean {
  return PHONE_KEYS.has(normalize(key));
}

export function maskPhone(value: unknown): unknown {
  if (typeof value !== 'string') {
    return REDACTED;
  }

  if (MASKED_PHONE.test(value)) {
    return value;
  }

  const digits = value.replace(/\D/g, '');
  return digits.length <= 3 ? REDACTED : `***${digits.slice(-3)}`;
}

const MASKED_PHONE = /^\*\*\*\d{1,3}$/;

export function redactValue(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Error || value instanceof Date) {
    return value;
  }

  if (seen.has(value)) {
    return CIRCULAR;
  }

  if (depth >= MAX_DEPTH) {
    return TOO_DEEP;
  }

  seen.add(value);

  try {
    if (Array.isArray(value)) {
      let changed = false;
      const next = value.map((item) => {
        const redacted = redactValue(item, depth + 1, seen);
        changed ||= redacted !== item;
        return redacted;
      });
      return changed ? next : value;
    }

    let changed = false;
    const next: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      if (isSensitiveKey(key)) {
        next[key] = REDACTED;
        changed = true;
        continue;
      }

      if (isPhoneKey(key)) {
        next[key] = maskPhone(item);
        changed = true;
        continue;
      }

      const redacted = redactValue(item, depth + 1, seen);
      changed ||= redacted !== item;
      next[key] = redacted;
    }

    return changed ? next : value;
  } finally {
    seen.delete(value);
  }
}

export function redactLogObject(
  object: Record<string, unknown>,
): Record<string, unknown> {
  return redactValue(object) as Record<string, unknown>;
}

const REDACT_LITERALS: readonly string[] = [
  'otp',
  'otpCode',
  'password',
  'secret',
  'jwtSecret',
  'token',
  'accessToken',
  'refreshToken',
  'apiKey',
  'authorization',
  'Authorization',
  'cookie',
  'Cookie',
  'phone',
  'phoneNumber',
];

export function redactionPaths(): string[] {
  return REDACT_LITERALS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]);
}

export function redactionCensor(value: unknown, path: string[]): unknown {
  const key = path[path.length - 1];
  return key !== undefined && isPhoneKey(key) ? maskPhone(value) : REDACTED;
}
