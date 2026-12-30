import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoleApiEntity } from './entities/role-api.entity.js';
import { RoleMenuEntity } from './entities/role-menu.entity.js';
import { RoleEntity } from './entities/role.entity.js';
import { RoleController } from './role.controller.js';
import { RoleService } from './role.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RoleEntity, RoleMenuEntity, RoleApiEntity]),
  ],
  controllers: [RoleController],
  providers: [RoleService],
})
export class RoleModule {}
