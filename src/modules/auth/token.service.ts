import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { EnvConfig } from '../../config/env.schema.js';
import { RedisService } from '../../redis/redis.service.js';
import type { TokenPayload } from './auth.types.js';

const VALID_TOKEN_KEY_PREFIX = 'valid_token:';
const USER_TOKENS_KEY_PREFIX = 'user_tokens:';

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

  private validTokenKey(userId: number, jti: string): string {
    return `${VALID_TOKEN_KEY_PREFIX}${userId}:${jti}`;
  }

  private userTokensKey(userId: number): string {
    return `${USER_TOKENS_KEY_PREFIX}${userId}`;
  }

  async createToken(user: { id: number; username: string }): Promise<string> {
    const jti = randomBytes(16).toString('hex');
    const expireSeconds = Math.max(1, this.expireMinutes * 60);
    const token = await this.jwtService.signAsync(
      {
        sub: user.username,
        id: user.id,
        jti,
      },
      {
        secret: this.secretKey,
        algorithm: this.algorithm,
        expiresIn: expireSeconds,
      },
    );

    await this.redisService.set(
      this.validTokenKey(user.id, jti),
      '1',
      expireSeconds,
    );
    await this.redisService.sadd(
      this.userTokensKey(user.id),
      [jti],
      expireSeconds,
    );
    return token;
  }

  async verifyToken(token: string): Promise<TokenPayload | null> {
    let payload: { id?: unknown; sub?: unknown; jti?: unknown };
    try {
      payload = await this.jwtService.verifyAsync<{
        id?: unknown;
        sub?: unknown;
        jti?: unknown;
      }>(token, {
        secret: this.secretKey,
        algorithms: [this.algorithm],
      });
    } catch {
      return null;
    }

    const id = typeof payload.id === 'number' ? payload.id : null;
    const username = typeof payload.sub === 'string' ? payload.sub : null;
    const jti =
      typeof payload.jti === 'string' && payload.jti.length > 0
        ? payload.jti
        : null;

    if (id === null || username === null || jti === null) {
      return null;
    }

    const isValid = await this.redisService.exists(this.validTokenKey(id, jti));
    if (!isValid) {
      return null;
    }

    return { id, username };
  }

  async invalidateTokens(userId: number): Promise<boolean> {
    const userTokensKey = this.userTokensKey(userId);
    const jtis = await this.redisService.smembers(userTokensKey);
    const keysToDelete = jtis.map((jti) => this.validTokenKey(userId, jti));
    keysToDelete.push(userTokensKey);

    await this.redisService.delete(...keysToDelete);
    return true;
  }
}
