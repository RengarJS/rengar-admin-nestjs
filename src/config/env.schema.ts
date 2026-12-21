import { z } from 'zod';

const booleanFromEnv = z.union([z.boolean(), z.string()]).transform((val) => {
  if (typeof val === 'boolean') return val;
  return ['true', '1', 'yes', 'on'].includes(val.trim().toLowerCase());
});

export const envSchema = z.object({
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8000),
  DEBUG: booleanFromEnv.default(false),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().default(''),
  DB_DATABASE: z.string().min(1),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(5),
  DB_ECHO: booleanFromEnv.default(false),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: booleanFromEnv.default(true),

  TOKEN_SECRET_KEY: z.string().min(1),
  TOKEN_ALGORITHM: z.string().default('HS256'),
  TOKEN_EXPIRE_MINUTES: z.coerce.number().int().positive().default(60),

  REDIS_HOST: z.string().min(1),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_DB: z.coerce.number().int().min(0).default(0),
  REDIS_PASSWORD: z.string().default(''),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}
