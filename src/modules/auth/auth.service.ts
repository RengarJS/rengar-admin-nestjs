import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  getPasswordHash,
  verifyPassword,
} from '../../common/utils/password.util.js';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { RedisService } from '../../redis/redis.service.js';
import { CaptchaService } from '../captcha/captcha.service.js';
import { MenuEntity } from '../menu/entities/menu.entity.js';
import { RoleMenuEntity } from '../role/entities/role-menu.entity.js';
import { RoleEntity } from '../role/entities/role.entity.js';
import { UserRoleEntity } from '../user/entities/user-role.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import type {
  AuthDetailResponse,
  AuthLoginRequest,
  AuthLoginResponse,
  AuthPasswordRequest,
} from './auth.schemas.js';
import type { CurrentUserInfo } from './auth.types.js';
import { TokenService } from './token.service.js';

// Precomputed dummy bcrypt hash to equalize login timing for nonexistent usernames
const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO9mW4kH7gK8z2F1tQ3rV5yB6nP8uW0xK';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleMenuEntity)
    private readonly roleMenuRepo: Repository<RoleMenuEntity>,
    @InjectRepository(MenuEntity)
    private readonly menuRepo: Repository<MenuEntity>,
    private readonly captchaService: CaptchaService,
    private readonly tokenService: TokenService,
    private readonly redisService: RedisService,
  ) {}

  async verifyUser(
    username: string,
    password: string,
  ): Promise<UserEntity | null> {
    const user = await this.userRepo.findOneBy({ username });
    if (!user) {
      await verifyPassword(password, DUMMY_PASSWORD_HASH);
      return null;
    }
    const valid = await verifyPassword(password, user.password);
    return valid ? user : null;
  }

  async login(data: AuthLoginRequest): Promise<ApiResponse<AuthLoginResponse>> {
    try {
      await this.captchaService.verifyCaptcha(data.captchaId, data.captchaCode);
    } catch (error) {
      if (error instanceof HttpException) {
        throw new BadRequestException('验证码错误');
      }
      throw error;
    }

    const user = await this.verifyUser(data.username, data.password);
    if (!user) {
      throw new BadRequestException('用户名或密码错误');
    }

    if (user.status === StatusEnum.DISABLED) {
      throw new BadRequestException('用户已被禁用，无法登录');
    }

    const token = await this.tokenService.createToken(user);
    return ResponseUtil.success({ token });
  }

  async detail(
    currentUser: CurrentUserInfo,
  ): Promise<ApiResponse<AuthDetailResponse>> {
    const user = await this.userRepo.findOneBy({ id: currentUser.id });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    let menuCodes: string[] = [];

    const userRoles = await this.userRoleRepo.find({
      select: { roleId: true },
      where: { userId: user.id },
    });
    const roleIds = userRoles.map((ur) => ur.roleId);

    let isAdmin = false;
    if (roleIds.length > 0) {
      const adminRoles = await this.roleRepo.find({
        select: { id: true },
        where: {
          id: In(roleIds),
          isAdmin: true,
          status: StatusEnum.ENABLED,
        },
      });
      isAdmin = adminRoles.length > 0;
    }

    if (isAdmin) {
      const allMenus = await this.menuRepo.find({
        select: { code: true },
        where: { status: StatusEnum.ENABLED },
      });
      menuCodes = Array.from(new Set(allMenus.map((m) => m.code)));
    } else if (roleIds.length > 0) {
      const roleMenus = await this.roleMenuRepo.find({
        select: { menuId: true },
        where: { roleId: In(roleIds) },
      });
      const menuIds = roleMenus.map((rm) => rm.menuId);
      if (menuIds.length > 0) {
        const menus = await this.menuRepo.find({
          select: { code: true },
          where: { id: In(menuIds) },
        });
        menuCodes = Array.from(new Set(menus.map((m) => m.code)));
      }
    }

    return ResponseUtil.success({
      id: user.id,
      username: user.username,
      codes: menuCodes,
    });
  }

  async logout(currentUser: CurrentUserInfo): Promise<ApiResponse<boolean>> {
    await this.tokenService.invalidateTokens(currentUser.id);
    return ResponseUtil.success(true);
  }

  async changePassword(
    data: AuthPasswordRequest,
    currentUser: CurrentUserInfo,
  ): Promise<ApiResponse<boolean>> {
    const user = await this.userRepo.findOneBy({ id: currentUser.id });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const valid = await verifyPassword(data.oldPassword, user.password);
    if (!valid) {
      throw new BadRequestException('原密码错误');
    }

    const hashedPassword = await getPasswordHash(data.newPassword);
    await this.userRepo.update({ id: user.id }, { password: hashedPassword });

    await this.tokenService.invalidateTokens(user.id);
    await this.redisService.delete(`user_detail:${user.id}`);

    return ResponseUtil.success(true);
  }
}
