import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EnvConfig } from '../../config/env.schema.js';
import type { RedisService } from '../../redis/redis.service.js';
import { TokenService } from './token.service.js';

describe('TokenService', () => {
  let service: TokenService;
  let kvStore: Map<string, string>;
  let setStore: Map<string, Set<string>>;
  let redisMock: Pick<
    RedisService,
    'set' | 'exists' | 'sadd' | 'smembers' | 'delete'
  >;

  beforeEach(() => {
    kvStore = new Map();
    setStore = new Map();
    redisMock = {
      set: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
        return true;
      }),
      exists: vi.fn(async (key: string) => kvStore.has(key)),
      sadd: vi.fn(async (key: string, values: string[]) => {
        const set = setStore.get(key) ?? new Set<string>();
        for (const v of values) set.add(v);
        setStore.set(key, set);
        return values.length;
      }),
      smembers: vi.fn(async (key: string) =>
        Array.from(setStore.get(key) ?? []),
      ),
      delete: vi.fn(async (...keys: string[]) => {
        let deleted = false;
        for (const k of keys) {
          deleted = kvStore.delete(k) || setStore.delete(k) || deleted;
        }
        return deleted;
      }),
    };

    const configMock = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'TOKEN_SECRET_KEY') {
          return 'test-secret-key-for-token-service-32-bytes';
        }
        if (key === 'TOKEN_ALGORITHM') return 'HS256';
        if (key === 'TOKEN_EXPIRE_MINUTES') return 60;
        return undefined;
      }),
    };

    service = new TokenService(
      new JwtService(),
      redisMock as unknown as RedisService,
      configMock as unknown as ConfigService<EnvConfig, true>,
    );
  });

  it('stores short jti keys instead of full JWTs and invalidates all user sessions via set index', async () => {
    const token1 = await service.createToken({ id: 7, username: 'alice' });
    const token2 = await service.createToken({ id: 7, username: 'alice' });

    expect(setStore.get('user_tokens:7')?.size).toBe(2);
    for (const key of kvStore.keys()) {
      expect(key).toMatch(/^valid_token:7:[0-9a-f]{32}$/);
    }

    await expect(service.verifyToken(token1)).resolves.toEqual({
      id: 7,
      username: 'alice',
    });
    await expect(service.verifyToken(token2)).resolves.toEqual({
      id: 7,
      username: 'alice',
    });

    await service.invalidateTokens(7);

    expect(kvStore.size).toBe(0);
    expect(setStore.size).toBe(0);
    await expect(service.verifyToken(token1)).resolves.toBeNull();
    await expect(service.verifyToken(token2)).resolves.toBeNull();
  });

  it('never writes forged or malformed tokens into Redis', async () => {
    await expect(service.verifyToken('forged.random.jwt')).resolves.toBeNull();
    expect(kvStore.size).toBe(0);
    expect(redisMock.set).not.toHaveBeenCalled();
  });
});
