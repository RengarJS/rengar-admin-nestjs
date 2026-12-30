import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type FindOptionsWhere,
  Like,
  Not,
  Repository,
} from 'typeorm';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  type BasePageResponse,
  buildPageResponse,
} from '../../common/utils/pagination.util.js';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { UserRoleEntity } from '../user/entities/user-role.entity.js';
import { RoleApiEntity } from './entities/role-api.entity.js';
import { RoleMenuEntity } from './entities/role-menu.entity.js';
import { RoleEntity } from './entities/role.entity.js';
import type {
  RoleAddRequest,
  RoleApiItem,
  RoleConfigApiRequest,
  RoleConfigMenuRequest,
  RoleDetailResponse,
  RoleEditRequest,
  RoleListPageRequest,
} from './role.schemas.js';

function toRoleDetail(role: RoleEntity): RoleDetailResponse {
  return {
    id: role.id,
    name: role.name,
    status: role.status,
    sort: role.sort,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

@Injectable()
export class RoleService {
  constructor(
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleMenuEntity)
    private readonly roleMenuRepo: Repository<RoleMenuEntity>,
    @InjectRepository(RoleApiEntity)
    private readonly roleApiRepo: Repository<RoleApiEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async add(data: RoleAddRequest): Promise<ApiResponse<boolean>> {
    const existing = await this.roleRepo.findOneBy({ name: data.name });
    if (existing) {
      throw new BadRequestException('角色名称已存在');
    }

    const role = this.roleRepo.create({
      name: data.name,
      status: data.status,
      sort: data.sort,
      isAdmin: false,
    });
    await this.roleRepo.save(role);
    return ResponseUtil.success(true);
  }

  async update(data: RoleEditRequest): Promise<ApiResponse<boolean>> {
    const role = await this.roleRepo.findOneBy({ id: data.id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.isAdmin) {
      throw new BadRequestException('不能修改管理员角色');
    }

    const existing = await this.roleRepo.findOne({
      where: { name: data.name, id: Not(data.id) },
    });
    if (existing) {
      throw new BadRequestException('角色名称已存在');
    }

    await this.roleRepo.update(
      { id: data.id },
      {
        name: data.name,
        status: data.status,
        sort: data.sort,
      },
    );
    return ResponseUtil.success(true);
  }

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const role = await this.roleRepo.findOneBy({ id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.isAdmin) {
      throw new BadRequestException('不能删除管理员角色');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(RoleMenuEntity, { roleId: id });
      await manager.delete(RoleApiEntity, { roleId: id });
      await manager.delete(UserRoleEntity, { roleId: id });
      await manager.delete(RoleEntity, { id });
    });
    return ResponseUtil.success(true);
  }

  async listPage(
    pageRequest: RoleListPageRequest,
  ): Promise<ApiResponse<BasePageResponse<RoleDetailResponse>>> {
    const where: FindOptionsWhere<RoleEntity> = {};
    if (pageRequest.name) {
      where.name = Like(`%${pageRequest.name}%`);
    }

    const [roles, total] = await this.roleRepo.findAndCount({
      where,
      order: { id: 'ASC' },
      skip: (pageRequest.current - 1) * pageRequest.size,
      take: pageRequest.size,
    });

    const records = roles.map(toRoleDetail);
    return ResponseUtil.success(
      buildPageResponse(pageRequest.current, pageRequest.size, total, records),
    );
  }

  async listEnabled(): Promise<ApiResponse<RoleDetailResponse[]>> {
    const roles = await this.roleRepo.find({
      where: { status: StatusEnum.ENABLED },
      order: { sort: 'ASC' },
    });
    return ResponseUtil.success(roles.map(toRoleDetail));
  }

  async detail(id: number): Promise<ApiResponse<RoleDetailResponse>> {
    const role = await this.roleRepo.findOneBy({ id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }
    return ResponseUtil.success(toRoleDetail(role));
  }

  async configMenu(data: RoleConfigMenuRequest): Promise<ApiResponse<boolean>> {
    const role = await this.roleRepo.findOneBy({ id: data.id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.isAdmin) {
      throw new BadRequestException('管理员角色禁止修改');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(RoleMenuEntity, { roleId: data.id });

      const uniqueMenuIds = Array.from(new Set(data.menuIds));
      if (uniqueMenuIds.length > 0) {
        const roleMenus = uniqueMenuIds.map((menuId) =>
          manager.create(RoleMenuEntity, {
            roleId: data.id,
            menuId,
          }),
        );
        await manager.save(RoleMenuEntity, roleMenus);
      }
    });

    return ResponseUtil.success(true);
  }

  async configDetail(id: number): Promise<ApiResponse<number[]>> {
    const role = await this.roleRepo.findOneBy({ id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    const roleMenus = await this.roleMenuRepo.find({
      select: { menuId: true },
      where: { roleId: id },
    });
    return ResponseUtil.success(roleMenus.map((rm) => rm.menuId));
  }

  async configApis(data: RoleConfigApiRequest): Promise<ApiResponse<boolean>> {
    const role = await this.roleRepo.findOneBy({ id: data.id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.isAdmin) {
      throw new BadRequestException('管理员角色禁止修改');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(RoleApiEntity, { roleId: data.id });

      if (data.apis.length > 0) {
        const seen = new Set<string>();
        const roleApis: RoleApiEntity[] = [];
        for (const item of data.apis) {
          const key = `${item.method}:${item.path}`;
          if (seen.has(key)) continue;
          seen.add(key);
          roleApis.push(
            manager.create(RoleApiEntity, {
              roleId: data.id,
              apiMethod: item.method,
              apiPath: item.path,
            }),
          );
        }
        if (roleApis.length > 0) {
          await manager.save(RoleApiEntity, roleApis);
        }
      }
    });

    return ResponseUtil.success(true);
  }

  async configApisDetail(id: number): Promise<ApiResponse<RoleApiItem[]>> {
    const role = await this.roleRepo.findOneBy({ id });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    const rows = await this.roleApiRepo.find({
      where: { roleId: id },
      order: { apiPath: 'ASC', apiMethod: 'ASC' },
    });
    return ResponseUtil.success(
      rows.map((row) => ({
        method: row.apiMethod,
        path: row.apiPath,
      })),
    );
  }
}
