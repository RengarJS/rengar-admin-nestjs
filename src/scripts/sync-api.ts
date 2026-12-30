import 'reflect-metadata';
import { Logger, RequestMethod } from '@nestjs/common';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants.js';
import {
  MetadataScanner,
  ModulesContainer,
  NestFactory,
  Reflector,
} from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { buildSwaggerDocument } from '../app.setup.js';
import { StatusEnum } from '../common/constants/status.enum.js';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { SKIP_API_CHECK_KEY } from '../common/decorators/skip-api-check.decorator.js';
import { ApiEntity } from '../modules/api/entities/api.entity.js';

const REQUEST_METHOD_NAMES: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
};

function joinRoutePath(prefix: string, subPath: string): string {
  const parts = [prefix, subPath]
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean);
  return `/${parts.join('/')}`;
}

function collectSkippedRouteKeys(
  modulesContainer: ModulesContainer,
  reflector: Reflector,
): Set<string> {
  const scanner = new MetadataScanner();
  const skipped = new Set<string>();

  for (const moduleRef of modulesContainer.values()) {
    for (const wrapper of moduleRef.controllers.values()) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      const prototype = Object.getPrototypeOf(instance) as object;
      const rawPrefix = Reflect.getMetadata(PATH_METADATA, metatype) as
        | string
        | string[]
        | undefined;
      const prefixes = Array.isArray(rawPrefix)
        ? rawPrefix
        : [rawPrefix ?? ''];

      for (const methodName of scanner.getAllMethodNames(prototype)) {
        const handler = (instance as Record<string, unknown>)[methodName];
        if (typeof handler !== 'function') continue;

        const requestMethod = Reflect.getMetadata(METHOD_METADATA, handler) as
          | number
          | undefined;
        if (requestMethod === undefined) continue;

        const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
          handler,
          metatype,
        ]);
        const skipApiCheck = reflector.getAllAndOverride<boolean>(
          SKIP_API_CHECK_KEY,
          [handler, metatype],
        );
        if (!isPublic && !skipApiCheck) continue;

        const httpMethod = REQUEST_METHOD_NAMES[requestMethod];
        if (!httpMethod) continue;

        const rawPath = Reflect.getMetadata(PATH_METADATA, handler) as
          | string
          | string[]
          | undefined;
        const subPaths = Array.isArray(rawPath) ? rawPath : [rawPath ?? ''];

        for (const prefix of prefixes) {
          for (const subPath of subPaths) {
            const fullPath = joinRoutePath(prefix, subPath);
            skipped.add(`${httpMethod}:${fullPath}`);
          }
        }
      }
    }
  }

  return skipped;
}

async function syncApis(): Promise<void> {
  const logger = new Logger('SyncApi');
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  await app.init();

  try {
    const modulesContainer = app.get(ModulesContainer);
    const reflector = app.get(Reflector);
    const skippedKeys = collectSkippedRouteKeys(modulesContainer, reflector);

    const document = buildSwaggerDocument(app);
    const discoveredMap = new Map<
      string,
      { name: string; group: string; method: string; path: string }
    >();

    for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
      if (!pathItem) continue;
      const entries: Array<[string, (typeof pathItem)['post']]> = [
        ['GET', pathItem.get],
        ['POST', pathItem.post],
        ['PUT', pathItem.put],
        ['PATCH', pathItem.patch],
        ['DELETE', pathItem.delete],
      ];

      for (const [method, op] of entries) {
        if (!op) continue;
        const key = `${method}:${path}`;
        if (skippedKeys.has(key)) continue;

        discoveredMap.set(key, {
          name: (op.summary || op.operationId || path).slice(0, 50),
          group: (op.tags?.[0] || '默认分组').slice(0, 50),
          method,
          path,
        });
      }
    }

    const dataSource = app.get(DataSource);
    let createdCount = 0;
    let updatedCount = 0;
    const staleKeys: string[] = [];

    await dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ApiEntity);
      const existingRows = await repo.find();
      const existingMap = new Map<string, ApiEntity>();
      for (const row of existingRows) {
        existingMap.set(`${row.method.toUpperCase()}:${row.path}`, row);
      }

      for (const [key, item] of discoveredMap.entries()) {
        const existing = existingMap.get(key);
        if (!existing) {
          await repo.save(
            repo.create({
              name: item.name,
              group: item.group,
              method: item.method,
              path: item.path,
              status: StatusEnum.ENABLED,
            }),
          );
          createdCount += 1;
        } else if (
          existing.name !== item.name ||
          existing.group !== item.group ||
          existing.method !== item.method
        ) {
          await repo.update(
            { id: existing.id },
            { name: item.name, group: item.group, method: item.method },
          );
          updatedCount += 1;
        }
      }

      for (const key of Array.from(existingMap.keys()).sort()) {
        if (!discoveredMap.has(key)) {
          staleKeys.push(key);
        }
      }
    });

    logger.log(
      `接口增量同步完成：扫描 ${discoveredMap.size} 个受控接口，新增 ${createdCount} 条，更新 ${updatedCount} 条，保留既有记录 ID 与状态。`,
    );
    if (staleKeys.length > 0) {
      logger.warn(
        `检测到 ${staleKeys.length} 条数据库接口在当前路由中已不存在（未自动删除，请按需人工清理）：\n${staleKeys.map((k) => `  - ${k.replace(':', ' ')}`).join('\n')}`,
      );
    }
  } finally {
    await app.close();
  }
}

await syncApis();
