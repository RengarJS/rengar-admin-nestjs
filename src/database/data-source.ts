import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnvFile } from '../config/env.loader.js';
import { validateEnv } from '../config/env.schema.js';
import { ApiEntity } from '../modules/api/entities/api.entity.js';
import { MenuEntity } from '../modules/menu/entities/menu.entity.js';
import { RoleApiEntity } from '../modules/role/entities/role-api.entity.js';
import { RoleMenuEntity } from '../modules/role/entities/role-menu.entity.js';
import { RoleEntity } from '../modules/role/entities/role.entity.js';
import { UserRoleEntity } from '../modules/user/entities/user-role.entity.js';
import { UserEntity } from '../modules/user/entities/user.entity.js';
import { InitialSchema1732721084000 } from './migrations/1732721084000-InitialSchema.js';

export function createDataSource(): DataSource {
  loadEnvFile();
  const env = validateEnv(process.env);

  return new DataSource({
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    logging: env.DB_ECHO,
    timezone: 'Z',
    extra: {
      connectionLimit: env.DB_POOL_SIZE,
      allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL,
    },
    entities: [
      UserEntity,
      UserRoleEntity,
      RoleEntity,
      RoleMenuEntity,
      RoleApiEntity,
      MenuEntity,
      ApiEntity,
    ],
    migrations: [InitialSchema1732721084000],
  });
}

export default createDataSource();
