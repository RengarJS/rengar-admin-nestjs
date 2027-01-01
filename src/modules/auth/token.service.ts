import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.schema.js';
import { RedisService } from '../../redis/redis.service.js';
import type { TokenPayload } from './auth.types.js';

function digest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class TokenService {
  private readonly expireMinutes: number;

  constructor(
    private readonly redisService: RedisService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.expireMinutes = configService.get('TOKEN_EXPIRE_MINUTES', {
      infer: true,
    });
  }

  async createToken({ id, username }: TokenPayload): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const hash = digest(token);
    const ttl = Math.max(1, this.expireMinutes * 60);
    await this.redisService.set(
      `valid_token:${hash}`,
      JSON.stringify({ id, username }),
      ttl,
    );
    await this.redisService.sadd(`user_tokens:${id}`, [hash], ttl);
    return token;
  }

  async verifyToken(token: string): Promise<TokenPayload | null> {
    if (!/^[0-9a-f]{64}$/.test(token)) return null;
    const hash = digest(token);
    const raw = await this.redisService.get(`valid_token:${hash}`);
    if (!raw) return null;
    try {
      const { id, username } = JSON.parse(raw) as TokenPayload;
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        typeof username !== 'string' ||
        !username
      )
        return null;
      if (!(await this.redisService.sismember(`user_tokens:${id}`, hash))) {
        return null;
      }
      return { id, username };
    } catch {
      return null;
    }
  }

  async invalidateTokens(userId: number): Promise<boolean> {
    const key = `user_tokens:${userId}`;
    const hashes = await this.redisService.smembers(key);
    await this.redisService.delete(
      key,
      ...hashes.map((hash) => `valid_token:${hash}`),
    );
    return true;
  }
}
