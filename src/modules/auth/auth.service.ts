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
  AuthPublicKeyResponse,
} from './auth.schemas.js';
import type { CurrentUserInfo } from './auth.types.js';
import { PasswordCryptoService } from './password-crypto.service.js';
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
    private readonly passwordCryptoService: PasswordCryptoService,
  ) {}

  async getPublicKey(): Promise<ApiResponse<AuthPublicKeyResponse>> {
    const publicKey = await this.passwordCryptoService.getPublicKey();
    return ResponseUtil.success({ publicKey });
  }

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
      await this.captchaService.consumeCaptchaToken(data.captchaToken);
    } catch (error) {
      if (error instanceof HttpException) {
        throw new BadRequestException('验证码已失效，请重新验证');
      }
      throw error;
    }

    const plainPassword = await this.passwordCryptoService.decryptPassword(
      data.password,
      { minLength: 6, maxLength: 24, fieldName: '密码' },
    );

    const user = await this.verifyUser(data.username, plainPassword);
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

    const enabledRoles =
      roleIds.length > 0
        ? await this.roleRepo.find({
            select: { id: true, isAdmin: true },
            where: {
              id: In(roleIds),
              status: StatusEnum.ENABLED,
            },
          })
        : [];

    const isAdmin = enabledRoles.some((role) => role.isAdmin);

    if (isAdmin) {
      const allMenus = await this.menuRepo.find({
        select: { code: true },
        where: { status: StatusEnum.ENABLED },
      });
      menuCodes = Array.from(new Set(allMenus.map((m) => m.code)));
    } else if (enabledRoles.length > 0) {
      const enabledRoleIds = enabledRoles.map((role) => role.id);
      const roleMenus = await this.roleMenuRepo.find({
        select: { menuId: true },
        where: { roleId: In(enabledRoleIds) },
      });
      const menuIds = roleMenus.map((rm) => rm.menuId);
      if (menuIds.length > 0) {
        const menus = await this.menuRepo.find({
          select: { code: true },
          where: { id: In(menuIds), status: StatusEnum.ENABLED },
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

    const oldPassword = await this.passwordCryptoService.decryptPassword(
      data.oldPassword,
      { minLength: 6, maxLength: 24, fieldName: '旧密码' },
    );
    const newPassword = await this.passwordCryptoService.decryptPassword(
      data.newPassword,
      { minLength: 6, maxLength: 24, fieldName: '新密码' },
    );

    const valid = await verifyPassword(oldPassword, user.password);
    if (!valid) {
      throw new BadRequestException('原密码错误');
    }

    const hashedPassword = await getPasswordHash(newPassword);
    await this.userRepo.update({ id: user.id }, { password: hashedPassword });

    await this.tokenService.invalidateTokens(user.id);

    return ResponseUtil.success(true);
  }
}
