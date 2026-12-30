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
import type {
  ApiAddRequest,
  ApiDetailResponse,
  ApiEditRequest,
  ApiListPageRequest,
} from './api.schemas.js';
import { ApiEntity } from './entities/api.entity.js';

function toApiDetail(api: ApiEntity): ApiDetailResponse {
  return {
    id: api.id,
    name: api.name,
    group: api.group,
    method: api.method,
    path: api.path,
    status: api.status,
    createdAt: api.createdAt,
    updatedAt: api.updatedAt,
  };
}

@Injectable()
export class ApiService {
  constructor(
    @InjectRepository(ApiEntity)
    private readonly apiRepo: Repository<ApiEntity>,
  ) {}

  async create(data: ApiAddRequest): Promise<ApiResponse<boolean>> {
    const existing = await this.apiRepo.findOneBy({
      method: data.method,
      path: data.path,
    });
    if (existing) {
      throw new BadRequestException(`接口 '${data.method} ${data.path}' 已存在`);
    }

    const api = this.apiRepo.create({
      name: data.name,
      group: data.group,
      method: data.method,
      path: data.path,
      status: data.status,
    });
    await this.apiRepo.save(api);
    return ResponseUtil.success(true);
  }

  async update(data: ApiEditRequest): Promise<ApiResponse<boolean>> {
    const api = await this.apiRepo.findOneBy({ id: data.id });
    if (!api) {
      throw new NotFoundException('接口不存在');
    }

    const existing = await this.apiRepo.findOne({
      where: { method: data.method, path: data.path, id: Not(data.id) },
    });
    if (existing) {
      throw new BadRequestException(`接口 '${data.method} ${data.path}' 已存在`);
    }

    await this.apiRepo.update(
      { id: data.id },
      {
        name: data.name,
        group: data.group,
        method: data.method,
        path: data.path,
        status: data.status,
      },
    );
    return ResponseUtil.success(true);
  }

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const result = await this.apiRepo.delete({ id });
    if (!result.affected) {
      throw new NotFoundException('接口不存在');
    }
    return ResponseUtil.success(true);
  }

  async detail(id: number): Promise<ApiResponse<ApiDetailResponse>> {
    const api = await this.apiRepo.findOneBy({ id });
    if (!api) {
      throw new NotFoundException('接口不存在');
    }
    return ResponseUtil.success(toApiDetail(api));
  }

  async listPage(
    pageRequest: ApiListPageRequest,
  ): Promise<ApiResponse<BasePageResponse<ApiDetailResponse>>> {
    const where: FindOptionsWhere<ApiEntity> = {};
    if (pageRequest.name) {
      where.name = Like(`%${pageRequest.name}%`);
    }
    if (pageRequest.group) {
      where.group = Like(`%${pageRequest.group}%`);
    }
    if (pageRequest.method) {
      where.method = Like(`%${pageRequest.method}%`);
    }
    if (pageRequest.path) {
      where.path = Like(`%${pageRequest.path}%`);
    }
    if (pageRequest.status !== undefined && pageRequest.status !== null) {
      where.status = pageRequest.status;
    }

    const [apis, total] = await this.apiRepo.findAndCount({
      where,
      order: { id: 'ASC' },
      skip: (pageRequest.current - 1) * pageRequest.size,
      take: pageRequest.size,
    });

    const records = apis.map(toApiDetail);
    return ResponseUtil.success(
      buildPageResponse(pageRequest.current, pageRequest.size, total, records),
    );
  }

  async listEnabled(): Promise<ApiResponse<ApiDetailResponse[]>> {
    const apis = await this.apiRepo.find({
      where: { status: StatusEnum.ENABLED },
      order: { group: 'ASC', path: 'ASC', method: 'ASC' },
    });
    return ResponseUtil.success(apis.map(toApiDetail));
  }
}
