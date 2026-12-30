import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { StatusEnum } from '../common/constants/status.enum.js';
import { getPasswordHash } from '../common/utils/password.util.js';
import { createDataSource } from '../database/data-source.js';
import { RoleEntity } from '../modules/role/entities/role.entity.js';
import { UserRoleEntity } from '../modules/user/entities/user-role.entity.js';
import { UserEntity } from '../modules/user/entities/user.entity.js';

async function initAndSyncAdmin(): Promise<void> {
  const logger = new Logger('SyncUser');
  const dataSource = createDataSource();
  await dataSource.initialize();

  try {
    const roleRepo = dataSource.getRepository(RoleEntity);
    const userRepo = dataSource.getRepository(UserEntity);
    const userRoleRepo = dataSource.getRepository(UserRoleEntity);

    let adminRole = await roleRepo.findOneBy({ isAdmin: true });
    if (!adminRole) {
      logger.log('创建超级管理员角色...');
      adminRole = await roleRepo.save(
        roleRepo.create({
          name: '超级管理员',
          status: StatusEnum.ENABLED,
          sort: 1,
          isAdmin: true,
        }),
      );
      logger.log(`超级管理员角色创建成功，ID: ${adminRole.id}`);
    } else {
      logger.log(`超级管理员角色已存在，ID: ${adminRole.id}`);
    }

    let adminUser = await userRepo.findOneBy({ username: 'admin' });
    if (!adminUser) {
      logger.log('创建管理员用户...');
      adminUser = await userRepo.save(
        userRepo.create({
          username: 'admin',
          password: await getPasswordHash('admin@2027'),
          status: StatusEnum.ENABLED,
        }),
      );
      logger.log(`管理员用户创建成功，ID: ${adminUser.id}`);
    } else {
      logger.log(`管理员用户已存在，ID: ${adminUser.id}`);
    }

    const existingUserRole = await userRoleRepo.findOneBy({
      userId: adminUser.id,
      roleId: adminRole.id,
    });
    if (!existingUserRole) {
      logger.log('关联用户到管理员角色...');
      await userRoleRepo.save(
        userRoleRepo.create({
          userId: adminUser.id,
          roleId: adminRole.id,
        }),
      );
      logger.log('用户与管理员角色关联成功');
    } else {
      logger.log('用户已关联到管理员角色');
    }

    logger.log('初始化完成！管理员账号: admin，默认密码: admin@2027');
  } finally {
    await dataSource.destroy();
  }
}

await initAndSyncAdmin();
