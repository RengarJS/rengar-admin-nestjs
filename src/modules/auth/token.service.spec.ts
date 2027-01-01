import type { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.schema.js';
import type { RedisService } from '../../redis/redis.service.js';
import { TokenService } from './token.service.js';

describe('TokenService', () => {
  let service: TokenService;
  let kvStore: Map<string, string>;
  let setStore: Map<string, Set<string>>;
  let redisMock: Pick<
    RedisService,
    'set' | 'get' | 'sadd' | 'sismember' | 'smembers' | 'delete'
  >;

  beforeEach(() => {
    kvStore = new Map();
    setStore = new Map();
    redisMock = {
      set: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
        return true;
      }),
      get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
      sadd: vi.fn(async (key: string, values: string[]) => {
        const set = setStore.get(key) ?? new Set<string>();
        for (const v of values) set.add(v);
        setStore.set(key, set);
        return values.length;
      }),
      sismember: vi.fn(
        async (key: string, member: string) =>
          setStore.get(key)?.has(member) ?? false,
      ),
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
        if (key === 'TOKEN_EXPIRE_MINUTES') return 60;
        return undefined;
      }),
    };

    service = new TokenService(
      redisMock as unknown as RedisService,
      configMock as unknown as ConfigService<EnvConfig, true>,
    );
  });

  it('stores token digests and invalidates all user sessions via set index', async () => {
    const token1 = await service.createToken({ id: 7, username: 'alice' });
    const token2 = await service.createToken({ id: 7, username: 'alice' });

    expect(token1).toMatch(/^[0-9a-f]{64}$/);
    expect(token1).not.toBe(token2);
    expect(kvStore.has(`valid_token:${token1}`)).toBe(false);
    expect(redisMock.set).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      3600,
    );
    expect(setStore.get('user_tokens:7')?.size).toBe(2);
    for (const key of kvStore.keys()) {
      expect(key).toMatch(/^valid_token:[0-9a-f]{64}$/);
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

  it('rejects a session left behind when its user index is revoked', async () => {
    const token = await service.createToken({ id: 7, username: 'alice' });
    setStore.delete('user_tokens:7');
    await expect(service.verifyToken(token)).resolves.toBeNull();
  });

  it('never writes forged or malformed tokens into Redis', async () => {
    await expect(service.verifyToken('forged.random.jwt')).resolves.toBeNull();
    expect(kvStore.size).toBe(0);
    expect(redisMock.set).not.toHaveBeenCalled();
  });
});
