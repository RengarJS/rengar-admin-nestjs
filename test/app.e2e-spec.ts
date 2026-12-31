import { constants, publicEncrypt } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { buildSwaggerDocument, configureApp } from '../src/app.setup.js';
import {
  MenuTypeEnum,
  StatusEnum,
} from '../src/common/constants/status.enum.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { AppValidationPipe } from '../src/common/pipes/app-validation.pipe.js';
import { getPasswordHash } from '../src/common/utils/password.util.js';
import { ApiController } from '../src/modules/api/api.controller.js';
import { ApiService } from '../src/modules/api/api.service.js';
import { ApiEntity } from '../src/modules/api/entities/api.entity.js';
import { AuthController } from '../src/modules/auth/auth.controller.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { ApiAuthGuard } from '../src/modules/auth/guards/api-auth.guard.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { PasswordCryptoService } from '../src/modules/auth/password-crypto.service.js';
import { TokenService } from '../src/modules/auth/token.service.js';
import { CaptchaController } from '../src/modules/captcha/captcha.controller.js';
import { CaptchaService } from '../src/modules/captcha/captcha.service.js';
import { MenuEntity } from '../src/modules/menu/entities/menu.entity.js';
import { MenuController } from '../src/modules/menu/menu.controller.js';
import { MenuService } from '../src/modules/menu/menu.service.js';
import { RoleApiEntity } from '../src/modules/role/entities/role-api.entity.js';
import { RoleMenuEntity } from '../src/modules/role/entities/role-menu.entity.js';
import { RoleEntity } from '../src/modules/role/entities/role.entity.js';
import { RoleController } from '../src/modules/role/role.controller.js';
import { RoleService } from '../src/modules/role/role.service.js';
import { UserRoleEntity } from '../src/modules/user/entities/user-role.entity.js';
import { UserEntity } from '../src/modules/user/entities/user.entity.js';
import { UserController } from '../src/modules/user/user.controller.js';
import { UserService } from '../src/modules/user/user.service.js';
import { RedisService } from '../src/redis/redis.service.js';

describe('API Contract (e2e)', () => {
  let app: INestApplication;
  let redisStore: Map<string, string>;
  let adminPasswordHash: string;
  let roleApisStore: Array<{
    id: number;
    roleId: number;
    apiMethod: string;
    apiPath: string;
  }>;

  const now = new Date('2025-11-27T15:00:00.000Z');

  beforeAll(async () => {
    redisStore = new Map();
    roleApisStore = [];
    adminPasswordHash = await getPasswordHash('admin@2027');

    const redisSetStore = new Map<string, Set<string>>();

    const fakeRedis = {
      set: vi.fn(async (key: string, value: string) => {
        redisStore.set(key, value);
        return true;
      }),
      setNx: vi.fn(async (key: string, value: string) => {
        if (redisStore.has(key)) return false;
        redisStore.set(key, value);
        return true;
      }),
      get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
      getDel: vi.fn(async (key: string) => {
        const value = redisStore.get(key) ?? null;
        redisStore.delete(key);
        return value;
      }),
      delete: vi.fn(async (...keys: string[]) => {
        let deleted = false;
        for (const k of keys) {
          deleted = redisStore.delete(k) || redisSetStore.delete(k) || deleted;
        }
        return deleted;
      }),
      exists: vi.fn(async (key: string) => redisStore.has(key)),
      sadd: vi.fn(async (key: string, values: string[]) => {
        const set = redisSetStore.get(key) ?? new Set<string>();
        for (const v of values) set.add(v);
        redisSetStore.set(key, set);
        return values.length;
      }),
      smembers: vi.fn(async (key: string) =>
        Array.from(redisSetStore.get(key) ?? []),
      ),
      isConnected: vi.fn(async () => true),
    };

    const adminUser: UserEntity = {
      id: 1,
      username: 'admin',
      password: adminPasswordHash,
      status: StatusEnum.ENABLED,
      createdAt: now,
      updatedAt: now,
    };

    const normalUser: UserEntity = {
      id: 2,
      username: 'guest',
      password: adminPasswordHash,
      status: StatusEnum.ENABLED,
      createdAt: now,
      updatedAt: now,
    };

    const operatorUser: UserEntity = {
      id: 3,
      username: 'operator',
      password: adminPasswordHash,
      status: StatusEnum.ENABLED,
      createdAt: now,
      updatedAt: now,
    };

    const adminRole: RoleEntity = {
      id: 1,
      name: '超级管理员',
      status: StatusEnum.ENABLED,
      sort: 1,
      isAdmin: true,
      createdAt: now,
      updatedAt: now,
    };

    const operatorRole: RoleEntity = {
      id: 2,
      name: '运营专员',
      status: StatusEnum.ENABLED,
      sort: 2,
      isAdmin: false,
      createdAt: now,
      updatedAt: now,
    };

    const userRepo = {
      findOneBy: vi.fn(async (where: { id?: number; username?: string }) => {
        if (where.id === 1 || where.username === 'admin') return adminUser;
        if (where.id === 2 || where.username === 'guest') return normalUser;
        if (where.id === 3 || where.username === 'operator')
          return operatorUser;
        return null;
      }),
      findAndCount: vi.fn(async () => [[adminUser], 1]),
      update: vi.fn(async () => ({ affected: 1 })),
      delete: vi.fn(async ({ id }: { id: number }) => ({
        affected: id === 999 ? 0 : 1,
      })),
    };

    const userRoleRepo = {
      find: vi.fn(async ({ where }: { where: { userId: number } }) => {
        if (where.userId === 1) return [{ roleId: 1 }];
        if (where.userId === 3) return [{ roleId: 2 }];
        return [];
      }),
    };

    const roleRepo = {
      find: vi.fn(async ({ where }: { where?: { id?: { _value?: number[] } } }) => {
        const ids = where?.id?._value;
        const all = [adminRole, operatorRole];
        if (!ids) return all;
        return all.filter((r) => ids.includes(r.id));
      }),
      findOneBy: vi.fn(async ({ id }: { id?: number }) => {
        if (id === 1) return adminRole;
        if (id === 2) return operatorRole;
        return null;
      }),
      findAndCount: vi.fn(async () => [[], 0]),
    };

    const roleMenuRepo = {
      find: vi.fn(async () => []),
    };

    const roleApiRepo = {
      find: vi.fn(async ({ where }: { where: { roleId: number } }) =>
        roleApisStore.filter((item) => item.roleId === where.roleId),
      ),
      findOne: vi.fn(
        async ({
          where,
        }: {
          where: {
            roleId: { _value?: number[] };
            apiMethod: string;
            apiPath: string;
          };
        }) => {
          const roleIds = where.roleId?._value ?? [];
          return (
            roleApisStore.find(
              (item) =>
                roleIds.includes(item.roleId) &&
                item.apiMethod === where.apiMethod &&
                item.apiPath === where.apiPath,
            ) ?? null
          );
        },
      ),
    };

    const menuRepo = {
      find: vi.fn(async () => [
        {
          id: 1,
          name: '系统管理',
          sort: 1,
          status: StatusEnum.ENABLED,
          type: MenuTypeEnum.MENU,
          parentId: 0,
          code: 'menu0001',
          createdAt: now,
          updatedAt: now,
        },
      ]),
      findOneBy: vi.fn(async () => null),
    };

    const apiRepo = {
      findOneBy: vi.fn(
        async ({ method, path }: { method?: string; path?: string }) =>
          method === 'POST' && path === '/user/list/page'
            ? {
                id: 10,
                name: '用户列表',
                group: '用户',
                method: 'POST',
                path: '/user/list/page',
                status: StatusEnum.ENABLED,
                createdAt: now,
                updatedAt: now,
              }
            : null,
      ),
      find: vi.fn(async () => []),
      findAndCount: vi.fn(async () => [[], 0]),
    };

    const fakeManager = {
      delete: vi.fn(async (entity: unknown, criteria: { roleId?: number }) => {
        if (entity === RoleApiEntity && criteria.roleId !== undefined) {
          roleApisStore = roleApisStore.filter(
            (r) => r.roleId !== criteria.roleId,
          );
        }
      }),
      create: vi.fn((_entity: unknown, data: Record<string, unknown>) => data),
      save: vi.fn(async (entity: unknown, rows: unknown[]) => {
        if (entity === RoleApiEntity) {
          for (const row of rows as Array<{
            roleId: number;
            apiMethod: string;
            apiPath: string;
          }>) {
            roleApisStore.push({
              id: roleApisStore.length + 1,
              roleId: row.roleId,
              apiMethod: row.apiMethod,
              apiPath: row.apiPath,
            });
          }
        }
      }),
    };

    const fakeDataSource = {
      transaction: vi.fn(async (cb: (manager: unknown) => Promise<unknown>) =>
        cb(fakeManager),
      ),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              TOKEN_SECRET_KEY: 'test-secret-key-for-contract-tests-32-bytes',
              TOKEN_ALGORITHM: 'HS256',
              TOKEN_EXPIRE_MINUTES: 60,
            }),
          ],
        }),
        JwtModule.register({}),
      ],
      controllers: [
        CaptchaController,
        AuthController,
        UserController,
        RoleController,
        MenuController,
        ApiController,
      ],
      providers: [
        CaptchaService,
        TokenService,
        PasswordCryptoService,
        AuthService,
        UserService,
        RoleService,
        MenuService,
        ApiService,
        JwtAuthGuard,
        ApiAuthGuard,
        { provide: RedisService, useValue: fakeRedis },
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: getRepositoryToken(UserRoleEntity), useValue: userRoleRepo },
        { provide: getRepositoryToken(RoleEntity), useValue: roleRepo },
        { provide: getRepositoryToken(RoleMenuEntity), useValue: roleMenuRepo },
        { provide: getRepositoryToken(RoleApiEntity), useValue: roleApiRepo },
        { provide: getRepositoryToken(MenuEntity), useValue: menuRepo },
        { provide: getRepositoryToken(ApiEntity), useValue: apiRepo },
        { provide: getDataSourceToken(), useValue: fakeDataSource },
        { provide: APP_PIPE, useClass: AppValidationPipe },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: APP_GUARD, useExisting: ApiAuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function encryptWithServerPublicKey(plainText: string): Promise<string> {
    const keyRes = await request(app.getHttpServer())
      .post('/auth/public-key')
      .expect(200);
    const publicKey = keyRes.body.data.publicKey as string;
    return publicEncrypt(
      {
        key: publicKey,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(plainText, 'utf8'),
    ).toString('base64');
  }

  async function loginAs(username: string): Promise<string> {
    const captchaRes = await request(app.getHttpServer())
      .post('/captcha/generate')
      .expect(200);
    const captchaId = captchaRes.body.data.captchaId as string;
    const stored = JSON.parse(redisStore.get(`captcha:${captchaId}`)!) as {
      x: number;
    };

    const verifyRes = await request(app.getHttpServer())
      .post('/captcha/verify')
      .send({ captchaId, x: stored.x, duration: 600 })
      .expect(200);
    const captchaToken = verifyRes.body.data.captchaToken as string;

    const encryptedPassword = await encryptWithServerPublicKey('admin@2027');

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password: encryptedPassword, captchaToken })
      .expect(200);
    return loginRes.body.data.token as string;
  }

  it('registers all 36 routes matching rengar-admin-fastapi', () => {
    const doc = buildSwaggerDocument(app);
    const paths = Object.keys(doc.paths ?? {}).sort();
    expect(paths).toEqual([
      '/api/add',
      '/api/delete',
      '/api/detail',
      '/api/edit',
      '/api/list/enabled',
      '/api/list/page',
      '/auth/detail',
      '/auth/login',
      '/auth/logout',
      '/auth/password',
      '/auth/public-key',
      '/captcha/generate',
      '/captcha/verify',
      '/menu/add',
      '/menu/button/list',
      '/menu/button/tree/enabled',
      '/menu/delete',
      '/menu/detail',
      '/menu/edit',
      '/menu/tree',
      '/role/add',
      '/role/api/config',
      '/role/api/config/detail',
      '/role/config',
      '/role/config/detail',
      '/role/delete',
      '/role/detail',
      '/role/edit',
      '/role/list/enabled',
      '/role/list/page',
      '/user/add',
      '/user/delete',
      '/user/detail',
      '/user/edit',
      '/user/list/page',
      '/user/password',
    ]);
  });

  it('returns 401 with unauth envelope when token is missing', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/detail')
      .expect(401);
    expect(res.body).toEqual({
      code: '401',
      message: 'unauthorized',
      data: null,
    });
  });

  it('returns 400 with validation message on invalid request body', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'a', password: '123' })
      .expect(400);

    expect(res.body).toEqual({
      code: '-1',
      message: '请求参数验证失败',
      data: null,
    });
  });

  it('completes slider captcha -> verify -> login -> detail -> user/list/page -> logout flow', async () => {
    const captchaRes = await request(app.getHttpServer())
      .post('/captcha/generate')
      .expect(200);
    const captchaId = captchaRes.body.data.captchaId as string;
    const stored = JSON.parse(redisStore.get(`captcha:${captchaId}`)!) as {
      x: number;
    };

    const verifyRes = await request(app.getHttpServer())
      .post('/captcha/verify')
      .send({ captcha_id: captchaId, x: stored.x, duration: 600 })
      .expect(200);
    const captchaToken = verifyRes.body.data.captchaToken as string;

    const encryptedPassword = await encryptWithServerPublicKey('admin@2027');

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        username: 'admin',
        password: encryptedPassword,
        captcha_token: captchaToken,
      })
      .expect(200);
    const token = loginRes.body.data.token as string;

    // Reusing captchaToken must fail
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: encryptedPassword, captchaToken })
      .expect(400);

    const detailRes = await request(app.getHttpServer())
      .post('/auth/detail')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(detailRes.body).toEqual({
      code: '000000',
      message: 'success',
      data: { id: 1, username: 'admin', codes: ['menu0001'] },
    });

    const usersRes = await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${token}`)
      .send({ current: 1, size: 10 })
      .expect(200);
    expect(usersRes.body.data.total).toBe(1);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/detail')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('enforces default-deny RBAC and role API binding by (method, path)', async () => {
    const adminToken = await loginAs('admin');
    const guestToken = await loginAs('guest');
    const operatorToken = await loginAs('operator');

    // User without role -> 403
    const noRoleRes = await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ current: 1, size: 10 })
      .expect(403);
    expect(noRoleRes.body.message).toBe('用户未分配角色，无权访问');

    // Unsynced API (not in apis table) -> default deny 403
    const unsyncedRes = await request(app.getHttpServer())
      .post('/role/list/page')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ current: 1, size: 10 })
      .expect(403);
    expect(unsyncedRes.body.message).toBe('接口未纳入接口管理，拒绝访问');

    // Synced API not yet assigned to operator role -> 403
    const unassignedRes = await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ current: 1, size: 10 })
      .expect(403);
    expect(unassignedRes.body.message).toBe('用户无权访问该接口');

    // Assign POST /user/list/page via /role/api/config -> now allowed
    await request(app.getHttpServer())
      .post('/role/api/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        id: 2,
        apis: [{ method: 'post', path: '/user/list/page' }],
      })
      .expect(200);

    const apiDetailRes = await request(app.getHttpServer())
      .post('/role/api/config/detail')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ id: 2 })
      .expect(200);
    expect(apiDetailRes.body.data).toEqual([
      { method: 'POST', path: '/user/list/page' },
    ]);

    await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ current: 1, size: 10 })
      .expect(200);
  });

  it('rejects plaintext passwords and accepts RSA-encrypted passwords for auth/user password endpoints', async () => {
    const adminToken = await loginAs('admin');

    // Plaintext password on /user/password must fail decryption
    const badRes = await request(app.getHttpServer())
      .post('/user/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        id: 2,
        newPassword: 'plaintext123',
        confirmPassword: 'plaintext123',
      })
      .expect(400);
    expect(badRes.body.message).toBe('密码解密失败，请刷新页面后重试');

    // Encrypted mismatched passwords on /user/password must fail after decrypt
    const mismatchRes = await request(app.getHttpServer())
      .post('/user/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        id: 2,
        newPassword: await encryptWithServerPublicKey('user@1234'),
        confirmPassword: await encryptWithServerPublicKey('user@5678'),
      })
      .expect(400);
    expect(mismatchRes.body.message).toBe('两次输入的密码不一致');

    // Encrypted matching passwords (two distinct OAEP ciphertexts) succeed
    await request(app.getHttpServer())
      .post('/user/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        id: 2,
        newPassword: await encryptWithServerPublicKey('user@1234'),
        confirmPassword: await encryptWithServerPublicKey('user@1234'),
      })
      .expect(200);

    // Encrypted /auth/password succeeds
    await request(app.getHttpServer())
      .post('/auth/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        oldPassword: await encryptWithServerPublicKey('admin@2027'),
        newPassword: await encryptWithServerPublicKey('admin@2028'),
      })
      .expect(200);
  });
});
