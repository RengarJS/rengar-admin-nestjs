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
import { SKIP_PERMISSION_KEY } from '../../../common/decorators/skip-permission.decorator.js';
import { RedisService } from '../../../redis/redis.service.js';
import { MenuEntity } from '../../menu/entities/menu.entity.js';
import { PermissionEntity } from '../../permission/entities/permission.entity.js';
import { RoleMenuEntity } from '../../role/entities/role-menu.entity.js';
import { RoleEntity } from '../../role/entities/role.entity.js';
import { UserRoleEntity } from '../../user/entities/user-role.entity.js';
import type { CurrentUserInfo } from '../auth.types.js';

const PERMISSION_CACHE_TTL_SECONDS = 300;

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleMenuEntity)
    private readonly roleMenuRepo: Repository<RoleMenuEntity>,
    @InjectRepository(MenuEntity)
    private readonly menuRepo: Repository<MenuEntity>,
    @InjectRepository(PermissionEntity)
    private readonly permissionRepo: Repository<PermissionEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const skipPermission = this.reflector.getAllAndOverride<boolean>(
      SKIP_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skipPermission) {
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
      return true;
    }

    const cacheKey = `user_permission:${currentUser.id}:${routePath}`;
    const cachedResult = await this.redisService.get(cacheKey);
    if (cachedResult === 'allowed') {
      return true;
    }
    if (cachedResult === 'denied') {
      throw new ForbiddenException('用户无权限访问该功能');
    }

    const userRoles = await this.userRoleRepo.find({
      select: { roleId: true },
      where: { userId: currentUser.id },
    });
    const roleIds = userRoles.map((ur) => ur.roleId);

    if (roleIds.length > 0) {
      const adminRoles = await this.roleRepo.find({
        select: { id: true },
        where: { id: In(roleIds), isAdmin: true },
      });
      if (adminRoles.length > 0) {
        return true;
      }
    }

    const permission = await this.permissionRepo.findOneBy({ path: routePath });
    if (!permission) {
      return true;
    }

    if (permission.status === StatusEnum.DISABLED) {
      await this.redisService.set(
        cacheKey,
        'denied',
        PERMISSION_CACHE_TTL_SECONDS,
      );
      throw new ForbiddenException('该功能已被禁用');
    }

    if (roleIds.length === 0) {
      await this.redisService.set(
        cacheKey,
        'denied',
        PERMISSION_CACHE_TTL_SECONDS,
      );
      throw new ForbiddenException('用户未分配角色，无权限访问');
    }

    const roleMenus = await this.roleMenuRepo.find({
      select: { menuId: true },
      where: { roleId: In(roleIds) },
    });
    const menuIds = roleMenus.map((rm) => rm.menuId);

    if (menuIds.length === 0) {
      await this.redisService.set(
        cacheKey,
        'denied',
        PERMISSION_CACHE_TTL_SECONDS,
      );
      throw new ForbiddenException('用户角色未分配菜单权限');
    }

    const menusWithPermission = await this.menuRepo.find({
      select: { id: true },
      where: {
        id: In(menuIds),
        permissionId: permission.id,
      },
    });

    if (menusWithPermission.length === 0) {
      await this.redisService.set(
        cacheKey,
        'denied',
        PERMISSION_CACHE_TTL_SECONDS,
      );
      throw new ForbiddenException('用户无权限访问该功能');
    }

    await this.redisService.set(
      cacheKey,
      'allowed',
      PERMISSION_CACHE_TTL_SECONDS,
    );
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
