import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { EnvConfig } from '../../config/env.schema.js';
import { RedisService } from '../../redis/redis.service.js';
import type { TokenPayload } from './auth.types.js';

const TOKEN_VERIFICATION_TTL_SECONDS = 300;
type JwtAlgorithm = NonNullable<JwtSignOptions['algorithm']>;

@Injectable()
export class TokenService {
  private readonly secretKey: string;
  private readonly algorithm: JwtAlgorithm;
  private readonly expireMinutes: number;

  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.secretKey = configService.get('TOKEN_SECRET_KEY', { infer: true });
    this.algorithm = configService.get('TOKEN_ALGORITHM', {
      infer: true,
    }) as JwtAlgorithm;
    this.expireMinutes = configService.get('TOKEN_EXPIRE_MINUTES', {
      infer: true,
    });
  }

  async createToken(user: { id: number; username: string }): Promise<string> {
    const expireSeconds = this.expireMinutes * 60;
    const token = await this.jwtService.signAsync(
      {
        sub: user.username,
        id: user.id,
      },
      {
        secret: this.secretKey,
        algorithm: this.algorithm,
        expiresIn: expireSeconds,
      },
    );

    await this.redisService.set(
      `valid_token:${user.id}:${token}`,
      '1',
      expireSeconds,
    );
    return token;
  }

  async verifyToken(token: string): Promise<TokenPayload | null> {
    const cacheKey = `token_verification:${token}`;
    const cached = await this.redisService.get(cacheKey);
    if (cached !== null) {
      try {
        const parsed = JSON.parse(cached) as {
          id?: number;
          username?: string;
        } | null;
        if (parsed === null) {
          return null;
        }
        if (
          typeof parsed.id === 'number' &&
          typeof parsed.username === 'string'
        ) {
          return { id: parsed.id, username: parsed.username };
        }
      } catch {
        // Ignore malformed cache and continue verification
      }
    }

    try {
      const payload = await this.jwtService.verifyAsync<{
        id?: unknown;
        sub?: unknown;
      }>(token, {
        secret: this.secretKey,
        algorithms: [this.algorithm],
      });

      const id = typeof payload.id === 'number' ? payload.id : null;
      const username = typeof payload.sub === 'string' ? payload.sub : null;

      if (id === null || username === null) {
        await this.redisService.set(
          cacheKey,
          JSON.stringify(null),
          TOKEN_VERIFICATION_TTL_SECONDS,
        );
        return null;
      }

      const isValid = await this.redisService.exists(
        `valid_token:${id}:${token}`,
      );
      if (!isValid) {
        await this.redisService.set(
          cacheKey,
          JSON.stringify(null),
          TOKEN_VERIFICATION_TTL_SECONDS,
        );
        return null;
      }

      const tokenPayload: TokenPayload = { id, username };
      await this.redisService.set(
        cacheKey,
        JSON.stringify(tokenPayload),
        TOKEN_VERIFICATION_TTL_SECONDS,
      );
      return tokenPayload;
    } catch {
      await this.redisService.set(
        cacheKey,
        JSON.stringify(null),
        TOKEN_VERIFICATION_TTL_SECONDS,
      );
      return null;
    }
  }

  async invalidateTokens(userId: number): Promise<boolean> {
    try {
      const pattern = `valid_token:${userId}:*`;
      const tokenKeys = await this.redisService.keys(pattern);
      if (tokenKeys.length > 0) {
        await this.redisService.delete(...tokenKeys);

        const cacheKeys: string[] = [];
        for (const key of tokenKeys) {
          const firstColon = key.indexOf(':');
          const secondColon = key.indexOf(':', firstColon + 1);
          if (secondColon !== -1) {
            const token = key.slice(secondColon + 1);
            cacheKeys.push(`token_verification:${token}`, `user_info:${token}`);
          }
        }
        if (cacheKeys.length > 0) {
          await this.redisService.delete(...cacheKeys);
        }
      }
      return true;
    } catch {
      return false;
    }
  }
}
