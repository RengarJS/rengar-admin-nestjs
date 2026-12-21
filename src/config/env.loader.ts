import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

export const SUPPORTED_ENVS = ['dev', 'test', 'prod'] as const;
export type AppEnv = (typeof SUPPORTED_ENVS)[number];

export function resolveAppEnv(): AppEnv {
  const raw = process.env.env?.trim() || mapNodeEnv(process.env.NODE_ENV);
  if (!raw) {
    return 'dev';
  }
  if ((SUPPORTED_ENVS as readonly string[]).includes(raw)) {
    return raw as AppEnv;
  }
  throw new Error(
    `Environment variable 'env' must be one of: ${SUPPORTED_ENVS.join(', ')} (got '${raw}')`,
  );
}

function mapNodeEnv(nodeEnv?: string): string | undefined {
  if (!nodeEnv) return undefined;
  const normalized = nodeEnv.trim().toLowerCase();
  if (normalized === 'development') return 'dev';
  if (normalized === 'production') return 'prod';
  if (normalized === 'test') return 'test';
  return normalized;
}

export function getEnvFilePath(
  appEnv: AppEnv = resolveAppEnv(),
): string | undefined {
  const filePath = resolve(process.cwd(), 'env', `.env.${appEnv}`);
  return existsSync(filePath) ? filePath : undefined;
}

export function loadEnvFile(appEnv: AppEnv = resolveAppEnv()): {
  appEnv: AppEnv;
  envFilePath?: string;
} {
  const envFilePath = getEnvFilePath(appEnv);
  if (envFilePath) {
    dotenv.config({ path: envFilePath, override: false });
  }
  return { appEnv, envFilePath };
}
