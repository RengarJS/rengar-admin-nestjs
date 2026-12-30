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
import { AuthController } from '../src/modules/auth/auth.controller.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { PermissionGuard } from '../src/modules/auth/guards/permission.guard.js';
import { TokenService } from '../src/modules/auth/token.service.js';
import { CaptchaController } from '../src/modules/captcha/captcha.controller.js';
import { CaptchaService } from '../src/modules/captcha/captcha.service.js';
import { MenuEntity } from '../src/modules/menu/entities/menu.entity.js';
import { MenuController } from '../src/modules/menu/menu.controller.js';
import { MenuService } from '../src/modules/menu/menu.service.js';
import { PermissionEntity } from '../src/modules/permission/entities/permission.entity.js';
import { PermissionController } from '../src/modules/permission/permission.controller.js';
import { PermissionService } from '../src/modules/permission/permission.service.js';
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

  const now = new Date('2025-11-27T15:00:00.000Z');

  beforeAll(async () => {
    redisStore = new Map();
    adminPasswordHash = await getPasswordHash('admin2025');

    const redisSetStore = new Map<string, Set<string>>();

    const fakeRedis = {
      set: vi.fn(async (key: string, value: string) => {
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

    const userRepo = {
      findOneBy: vi.fn(async (where: { id?: number; username?: string }) => {
        if (where.id === 1 || where.username === 'admin') return adminUser;
        if (where.id === 2 || where.username === 'guest') return normalUser;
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
        return [];
      }),
    };

    const roleRepo = {
      find: vi.fn(async () => [
        {
          id: 1,
          name: '超级管理员',
          status: StatusEnum.ENABLED,
          sort: 1,
          isAdmin: true,
          createdAt: now,
          updatedAt: now,
        },
      ]),
      findOneBy: vi.fn(async ({ id }: { id?: number }) =>
        id === 1
          ? {
              id: 1,
              name: '超级管理员',
              status: StatusEnum.ENABLED,
              sort: 1,
              isAdmin: true,
              createdAt: now,
              updatedAt: now,
            }
          : null,
      ),
      findAndCount: vi.fn(async () => [[], 0]),
    };

    const roleMenuRepo = {
      find: vi.fn(async () => []),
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
          permissionId: null,
          createdAt: now,
          updatedAt: now,
        },
      ]),
      findOneBy: vi.fn(async () => null),
    };

    const permissionRepo = {
      findOneBy: vi.fn(async ({ path }: { path?: string }) =>
        path === '/user/list/page'
          ? {
              id: 10,
              name: '用户列表',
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

    const fakeDataSource = {
      transaction: vi.fn(async (cb: (manager: unknown) => Promise<unknown>) =>
        cb({}),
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
        PermissionController,
      ],
      providers: [
        CaptchaService,
        TokenService,
        AuthService,
        UserService,
        RoleService,
        MenuService,
        PermissionService,
        JwtAuthGuard,
        PermissionGuard,
        { provide: RedisService, useValue: fakeRedis },
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: getRepositoryToken(UserRoleEntity), useValue: userRoleRepo },
        { provide: getRepositoryToken(RoleEntity), useValue: roleRepo },
        { provide: getRepositoryToken(RoleMenuEntity), useValue: roleMenuRepo },
        { provide: getRepositoryToken(MenuEntity), useValue: menuRepo },
        {
          provide: getRepositoryToken(PermissionEntity),
          useValue: permissionRepo,
        },
        { provide: getDataSourceToken(), useValue: fakeDataSource },
        { provide: APP_PIPE, useClass: AppValidationPipe },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: APP_GUARD, useExisting: PermissionGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers all 33 routes matching rengar-admin-python', () => {
    const doc = buildSwaggerDocument(app);
    const paths = Object.keys(doc.paths ?? {}).sort();
    expect(paths).toEqual([
      '/auth/detail',
      '/auth/login',
      '/auth/logout',
      '/auth/password',
      '/captcha/generate',
      '/captcha/verify',
      '/menu/add',
      '/menu/button/list',
      '/menu/button/tree/enabled',
      '/menu/delete',
      '/menu/detail',
      '/menu/edit',
      '/menu/tree',
      '/permission/add',
      '/permission/delete',
      '/permission/detail',
      '/permission/edit',
      '/permission/list/enabled',
      '/permission/list/page',
      '/role/add',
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

  it('completes slider captcha -> verify -> login (snake_case & camelCase) -> detail -> user/list/page -> logout flow', async () => {
    // 1. Generate slider captcha
    const captchaRes = await request(app.getHttpServer())
      .post('/captcha/generate')
      .expect(200);
    expect(captchaRes.body.code).toBe('000000');
    const captchaId = captchaRes.body.data.captchaId as string;
    expect(captchaRes.body.data.backgroundImage).toMatch(
      /^data:image\/png;base64,/,
    );
    expect(captchaRes.body.data.puzzleImage).toMatch(
      /^data:image\/png;base64,/,
    );
    const stored = JSON.parse(redisStore.get(`captcha:${captchaId}`)!) as {
      x: number;
      y: number;
    };

    // 2. Verify slider position to obtain one-time captchaToken
    const verifyRes = await request(app.getHttpServer())
      .post('/captcha/verify')
      .send({
        captcha_id: captchaId,
        x: stored.x,
        duration: 600,
      })
      .expect(200);
    expect(verifyRes.body.code).toBe('000000');
    const captchaToken = verifyRes.body.data.captchaToken as string;
    expect(captchaToken).toHaveLength(32);

    // 3. Login using snake_case alias (verifying Pydantic populate_by_name compatibility)
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        username: 'admin',
        password: 'admin2025',
        captcha_token: captchaToken,
      })
      .expect(200);

    expect(loginRes.body.code).toBe('000000');
    const token = loginRes.body.data.token as string;
    expect(typeof token).toBe('string');

    // Reusing captchaToken must fail
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        username: 'admin',
        password: 'admin2025',
        captchaToken,
      })
      .expect(400);

    // 4. Auth detail returns user info + enabled menu codes
    const detailRes = await request(app.getHttpServer())
      .post('/auth/detail')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(detailRes.body).toEqual({
      code: '000000',
      message: 'success',
      data: {
        id: 1,
        username: 'admin',
        codes: ['menu0001'],
      },
    });

    // 5. Protected route /user/list/page works for super admin and strips password
    const usersRes = await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${token}`)
      .send({ current: 1, size: 10 })
      .expect(200);

    expect(usersRes.body.code).toBe('000000');
    expect(usersRes.body.data.total).toBe(1);
    expect(usersRes.body.data.records[0]).not.toHaveProperty('password');
    expect(usersRes.body.data.records[0].username).toBe('admin');

    // 6. Logout invalidates token
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/detail')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('enforces RBAC 403 for non-admin user without assigned role', async () => {
    const captchaRes = await request(app.getHttpServer())
      .post('/captcha/generate')
      .expect(200);
    const captchaId = captchaRes.body.data.captchaId as string;
    const stored = JSON.parse(redisStore.get(`captcha:${captchaId}`)!) as {
      x: number;
    };

    const verifyRes = await request(app.getHttpServer())
      .post('/captcha/verify')
      .send({ captchaId, x: stored.x })
      .expect(200);
    const captchaToken = verifyRes.body.data.captchaToken as string;

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        username: 'guest',
        password: 'admin2025',
        captchaToken,
      })
      .expect(200);

    const token = loginRes.body.data.token as string;
    const forbiddenRes = await request(app.getHttpServer())
      .post('/user/list/page')
      .set('Authorization', `Bearer ${token}`)
      .send({ current: 1, size: 10 })
      .expect(403);

    expect(forbiddenRes.body).toEqual({
      code: '-1',
      message: '用户未分配角色，无权限访问',
      data: null,
    });
  });
});
