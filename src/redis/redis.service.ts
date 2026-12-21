import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { EnvConfig } from '../config/env.schema.js';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor(configService: ConfigService<EnvConfig, true>) {
    const host = configService.get('REDIS_HOST', { infer: true });
    const port = configService.get('REDIS_PORT', { infer: true });
    const db = configService.get('REDIS_DB', { infer: true });
    const password = configService.get('REDIS_PASSWORD', { infer: true });

    this.client = new Redis({
      host,
      port,
      db,
      password: password || undefined,
      connectTimeout: 5000,
      commandTimeout: 5000,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });

    this.client.on('error', (err) => {
      this.logger.error(`Redis client error: ${err.message}`);
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      await this.client.ping();
      this.logger.log('Redis connection successful');
    } catch (error) {
      this.logger.error(
        `Redis connection failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  async set(
    key: string,
    value: string,
    expireSeconds?: number,
  ): Promise<boolean> {
    try {
      if (expireSeconds !== undefined && expireSeconds > 0) {
        const res = await this.client.set(key, value, 'EX', expireSeconds);
        return res === 'OK';
      }
      const res = await this.client.set(key, value);
      return res === 'OK';
    } catch (error) {
      this.logger.error(
        `Redis SET failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      this.logger.error(
        `Redis GET failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  async delete(...keys: string[]): Promise<boolean> {
    if (keys.length === 0) return false;
    try {
      const deleted = await this.client.del(...keys);
      return deleted > 0;
    } catch (error) {
      this.logger.error(
        `Redis DELETE failed: keys=${keys.join(',')}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const count = await this.client.exists(key);
      return count > 0;
    } catch (error) {
      this.logger.error(
        `Redis EXISTS failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      const result: string[] = [];
      let cursor = '0';
      do {
        const [nextCursor, batch] = await this.client.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        result.push(...batch);
      } while (cursor !== '0');
      return result;
    } catch (error) {
      this.logger.error(
        `Redis KEYS/SCAN failed: pattern=${pattern}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  async isConnected(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
