import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { buildSwaggerDocument } from '../app.setup.js';
import { StatusEnum } from '../common/constants/status.enum.js';
import { PermissionEntity } from '../modules/permission/entities/permission.entity.js';

async function syncPermissions(): Promise<void> {
  const logger = new Logger('SyncPermission');
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  await app.init();

  try {
    const document = buildSwaggerDocument(app);
    const routes: Array<{ path: string; name: string; status: StatusEnum }> =
      [];

    for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
      if (!pathItem) continue;
      const operations = [
        pathItem.get,
        pathItem.post,
        pathItem.put,
        pathItem.patch,
        pathItem.delete,
      ].filter((op): op is NonNullable<typeof op> => Boolean(op));

      const firstOp = operations[0];
      if (!firstOp) continue;

      routes.push({
        path,
        name: firstOp.summary || firstOp.operationId || path,
        status: StatusEnum.ENABLED,
      });
    }

    const dataSource = app.get(DataSource);
    await dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .delete()
        .from(PermissionEntity)
        .execute();
      if (routes.length > 0) {
        const entities = routes.map((route) =>
          manager.create(PermissionEntity, {
            name: route.name,
            path: route.path,
            status: route.status,
          }),
        );
        await manager.save(PermissionEntity, entities);
      }
    });

    logger.log(`权限数据已同步到数据库，共处理了 ${routes.length} 个路由`);
  } finally {
    await app.close();
  }
}

await syncPermissions();
