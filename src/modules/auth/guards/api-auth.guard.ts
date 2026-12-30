import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { In, Repository } from 'typeorm';
import { StatusEnum } from '../../../common/constants/status.enum.js';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator.js';
import { SKIP_API_CHECK_KEY } from '../../../common/decorators/skip-api-check.decorator.js';
import { ApiEntity } from '../../api/entities/api.entity.js';
import { RoleApiEntity } from '../../role/entities/role-api.entity.js';
import { RoleEntity } from '../../role/entities/role.entity.js';
import { UserRoleEntity } from '../../user/entities/user-role.entity.js';
import type { CurrentUserInfo } from '../auth.types.js';

@Injectable()
export class ApiAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleApiEntity)
    private readonly roleApiRepo: Repository<RoleApiEntity>,
    @InjectRepository(ApiEntity)
    private readonly apiRepo: Repository<ApiEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const skipApiCheck = this.reflector.getAllAndOverride<boolean>(
      SKIP_API_CHECK_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skipApiCheck) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: CurrentUserInfo }>();
    const currentUser = request.user;
    if (!currentUser) {
      throw new UnauthorizedException('无效的认证凭证');
    }

    const routePath = this.resolveRoutePath(request);
    if (!routePath) {
      throw new ForbiddenException('接口未纳入接口管理，拒绝访问');
    }
    const routeMethod = request.method.toUpperCase();

    const userRoles = await this.userRoleRepo.find({
      select: { roleId: true },
      where: { userId: currentUser.id },
    });
    const roleIds = userRoles.map((ur) => ur.roleId);
    if (roleIds.length === 0) {
      throw new ForbiddenException('用户未分配角色，无权访问');
    }

    const enabledRoles = await this.roleRepo.find({
      select: { id: true, isAdmin: true },
      where: { id: In(roleIds), status: StatusEnum.ENABLED },
    });
    if (enabledRoles.length === 0) {
      throw new ForbiddenException('用户未分配可用角色，无权访问');
    }

    if (enabledRoles.some((role) => role.isAdmin)) {
      return true;
    }

    // 按 (method, path) 查找接口定义：未入表默认拒绝（403）
    const apiRecord = await this.apiRepo.findOneBy({
      method: routeMethod,
      path: routePath,
    });
    if (!apiRecord) {
      throw new ForbiddenException('接口未纳入接口管理，拒绝访问');
    }

    if (apiRecord.status === StatusEnum.DISABLED) {
      throw new ForbiddenException('该接口已被禁用');
    }

    const enabledRoleIds = enabledRoles.map((role) => role.id);
    const hasAccess = await this.roleApiRepo.findOne({
      select: { id: true },
      where: {
        roleId: In(enabledRoleIds),
        apiMethod: routeMethod,
        apiPath: routePath,
      },
    });

    if (!hasAccess) {
      throw new ForbiddenException('用户无权访问该接口');
    }

    return true;
  }

  private resolveRoutePath(request: Request): string | null {
    const route = request.route as { path?: unknown } | undefined;
    if (!route || typeof route.path !== 'string') {
      return null;
    }
    const combined = `${request.baseUrl ?? ''}${route.path}`;
    const normalized = combined.startsWith('/') ? combined : `/${combined}`;
    return normalized.length > 1 && normalized.endsWith('/')
      ? normalized.slice(0, -1)
      : normalized;
  }
}
