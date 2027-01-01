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
      throw error;
    }
  }

  async setNx(
    key: string,
    value: string,
    expireSeconds?: number,
  ): Promise<boolean> {
    try {
      if (expireSeconds !== undefined && expireSeconds > 0) {
        const res = await this.client.set(
          key,
          value,
          'EX',
          expireSeconds,
          'NX',
        );
        return res === 'OK';
      }
      const res = await this.client.set(key, value, 'NX');
      return res === 'OK';
    } catch (error) {
      this.logger.error(
        `Redis SET NX failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      this.logger.error(
        `Redis GET failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  async getDel(key: string): Promise<string | null> {
    try {
      return await this.client.getdel(key);
    } catch (error) {
      this.logger.error(
        `Redis GETDEL failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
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
      throw error;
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
      throw error;
    }
  }

  async sadd(
    key: string,
    values: string[],
    expireSeconds?: number,
  ): Promise<number> {
    if (values.length === 0) return 0;
    try {
      if (expireSeconds !== undefined && expireSeconds > 0) {
        const results = await this.client
          .pipeline()
          .sadd(key, ...values)
          .expire(key, expireSeconds)
          .exec();
        const saddResult = results?.[0];
        if (saddResult?.[0]) {
          throw saddResult[0];
        }
        return Number(saddResult?.[1] ?? 0);
      }
      return await this.client.sadd(key, ...values);
    } catch (error) {
      this.logger.error(
        `Redis SADD failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  async sismember(key: string, member: string): Promise<boolean> {
    return (await this.client.sismember(key, member)) === 1;
  }

  async smembers(key: string): Promise<string[]> {
    try {
      return await this.client.smembers(key);
    } catch (error) {
      this.logger.error(
        `Redis SMEMBERS failed: key=${key}, error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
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
