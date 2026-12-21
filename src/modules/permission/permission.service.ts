import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, Like, Not, Repository } from 'typeorm';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  type BasePageResponse,
  buildPageResponse,
} from '../../common/utils/pagination.util.js';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { PermissionEntity } from './entities/permission.entity.js';
import type {
  PermissionAddRequest,
  PermissionDetailResponse,
  PermissionEditRequest,
  PermissionListPageRequest,
} from './permission.schemas.js';

function toPermissionDetail(
  permission: PermissionEntity,
): PermissionDetailResponse {
  return {
    id: permission.id,
    name: permission.name,
    path: permission.path,
    status: permission.status,
    createdAt: permission.createdAt,
    updatedAt: permission.updatedAt,
  };
}

@Injectable()
export class PermissionService {
  constructor(
    @InjectRepository(PermissionEntity)
    private readonly permissionRepo: Repository<PermissionEntity>,
  ) {}

  async create(data: PermissionAddRequest): Promise<ApiResponse<boolean>> {
    const existing = await this.permissionRepo.findOneBy({ path: data.path });
    if (existing) {
      throw new BadRequestException(`路径 '${data.path}' 已存在`);
    }

    const permission = this.permissionRepo.create({
      name: data.name,
      path: data.path,
      status: data.status,
    });
    await this.permissionRepo.save(permission);
    return ResponseUtil.success(true);
  }

  async update(data: PermissionEditRequest): Promise<ApiResponse<boolean>> {
    const permission = await this.permissionRepo.findOneBy({ id: data.id });
    if (!permission) {
      throw new NotFoundException('权限不存在');
    }

    const existing = await this.permissionRepo.findOne({
      where: { path: data.path, id: Not(data.id) },
    });
    if (existing) {
      throw new BadRequestException(`路径 '${data.path}' 已存在`);
    }

    await this.permissionRepo.update(
      { id: data.id },
      {
        name: data.name,
        path: data.path,
        status: data.status,
      },
    );
    return ResponseUtil.success(true);
  }

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const result = await this.permissionRepo.delete({ id });
    if (!result.affected) {
      throw new NotFoundException('权限不存在');
    }
    return ResponseUtil.success(true);
  }

  async detail(id: number): Promise<ApiResponse<PermissionDetailResponse>> {
    const permission = await this.permissionRepo.findOneBy({ id });
    if (!permission) {
      throw new NotFoundException('权限不存在');
    }
    return ResponseUtil.success(toPermissionDetail(permission));
  }

  async listPage(
    pageRequest: PermissionListPageRequest,
  ): Promise<ApiResponse<BasePageResponse<PermissionDetailResponse>>> {
    const where: FindOptionsWhere<PermissionEntity> = {};
    if (pageRequest.name) {
      where.name = Like(`%${pageRequest.name}%`);
    }
    if (pageRequest.path) {
      where.path = Like(`%${pageRequest.path}%`);
    }
    if (pageRequest.status !== undefined && pageRequest.status !== null) {
      where.status = pageRequest.status;
    }

    const [permissions, total] = await this.permissionRepo.findAndCount({
      where,
      order: { id: 'ASC' },
      skip: (pageRequest.current - 1) * pageRequest.size,
      take: pageRequest.size,
    });

    const records = permissions.map(toPermissionDetail);
    return ResponseUtil.success(
      buildPageResponse(pageRequest.current, pageRequest.size, total, records),
    );
  }

  async listEnabled(): Promise<ApiResponse<PermissionDetailResponse[]>> {
    const permissions = await this.permissionRepo.find({
      where: { status: StatusEnum.ENABLED },
    });
    return ResponseUtil.success(permissions.map(toPermissionDetail));
  }
}
