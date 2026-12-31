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
  QueryFailedError,
  Repository,
} from 'typeorm';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  type BasePageResponse,
  buildPageResponse,
} from '../../common/utils/pagination.util.js';
import { getPasswordHash } from '../../common/utils/password.util.js';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { PasswordCryptoService } from '../auth/password-crypto.service.js';
import { TokenService } from '../auth/token.service.js';
import { UserRoleEntity } from './entities/user-role.entity.js';
import { UserEntity } from './entities/user.entity.js';
import type {
  UserAddRequest,
  UserDetailResponse,
  UserEditRequest,
  UserListPageRequest,
  UserPageListItem,
  UserPasswordRequest,
} from './user.schemas.js';

function toUserPageListItem(user: UserEntity): UserPageListItem {
  return {
    id: user.id,
    username: user.username,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isDuplicateEntryError(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverErr = (
    error as QueryFailedError & {
      driverError?: { code?: string; errno?: number };
    }
  ).driverError;
  return driverErr?.code === 'ER_DUP_ENTRY' || driverErr?.errno === 1062;
}

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly tokenService: TokenService,
    private readonly passwordCryptoService: PasswordCryptoService,
  ) {}

  async create(data: UserAddRequest): Promise<ApiResponse<boolean>> {
    const existing = await this.userRepo.findOneBy({ username: data.username });
    if (existing) {
      throw new BadRequestException('用户名已存在');
    }

    const plainPassword = await this.passwordCryptoService.decryptPassword(
      data.password,
      { minLength: 6, maxLength: 128, fieldName: '密码' },
    );
    const hashedPassword = await getPasswordHash(plainPassword);

    try {
      await this.dataSource.transaction(async (manager) => {
        const user = manager.create(UserEntity, {
          username: data.username,
          password: hashedPassword,
          status: data.status,
        });
        const savedUser = await manager.save(UserEntity, user);

        if (data.roleIds.length > 0) {
          const userRoles = data.roleIds.map((roleId) =>
            manager.create(UserRoleEntity, {
              userId: savedUser.id,
              roleId,
            }),
          );
          await manager.save(UserRoleEntity, userRoles);
        }
      });
    } catch (error) {
      if (isDuplicateEntryError(error)) {
        throw new BadRequestException('用户名已存在');
      }
      throw error;
    }

    return ResponseUtil.success(true);
  }

  async update(data: UserEditRequest): Promise<ApiResponse<boolean>> {
    let shouldInvalidateTokens = false;

    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOneBy(UserEntity, { id: data.id });
      if (!user) {
        throw new NotFoundException('用户不存在');
      }

      if (data.status !== undefined && data.status !== null) {
        if (
          user.status === StatusEnum.ENABLED &&
          data.status === StatusEnum.DISABLED
        ) {
          shouldInvalidateTokens = true;
        }
        await manager.update(
          UserEntity,
          { id: data.id },
          { status: data.status },
        );
      }

      await manager.delete(UserRoleEntity, { userId: data.id });

      if (data.roleIds.length > 0) {
        const userRoles = data.roleIds.map((roleId) =>
          manager.create(UserRoleEntity, {
            userId: data.id,
            roleId,
          }),
        );
        await manager.save(UserRoleEntity, userRoles);
      }
    });

    if (shouldInvalidateTokens) {
      await this.tokenService.invalidateTokens(data.id);
    }

    return ResponseUtil.success(true);
  }

  async changePassword(
    data: UserPasswordRequest,
  ): Promise<ApiResponse<boolean>> {
    const user = await this.userRepo.findOneBy({ id: data.id });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const newPassword = await this.passwordCryptoService.decryptPassword(
      data.newPassword,
      { minLength: 6, maxLength: 128, fieldName: '新密码' },
    );
    const confirmPassword = await this.passwordCryptoService.decryptPassword(
      data.confirmPassword,
      { minLength: 6, maxLength: 128, fieldName: '确认密码' },
    );
    if (newPassword !== confirmPassword) {
      throw new BadRequestException('两次输入的密码不一致');
    }

    const hashedPassword = await getPasswordHash(newPassword);
    await this.userRepo.update({ id: data.id }, { password: hashedPassword });
    await this.tokenService.invalidateTokens(data.id);

    return ResponseUtil.success(true);
  }

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const result = await this.userRepo.delete({ id });
    if (!result.affected) {
      throw new NotFoundException('用户不存在');
    }

    await this.tokenService.invalidateTokens(id);
    return ResponseUtil.success(true);
  }

  async listPage(
    pageRequest: UserListPageRequest,
  ): Promise<ApiResponse<BasePageResponse<UserPageListItem>>> {
    const where: FindOptionsWhere<UserEntity> = {};
    if (pageRequest.username) {
      where.username = Like(`%${pageRequest.username}%`);
    }

    const [users, total] = await this.userRepo.findAndCount({
      where,
      order: { id: 'ASC' },
      skip: (pageRequest.current - 1) * pageRequest.size,
      take: pageRequest.size,
    });

    const records = users.map(toUserPageListItem);
    return ResponseUtil.success(
      buildPageResponse(pageRequest.current, pageRequest.size, total, records),
    );
  }

  async detail(id: number): Promise<ApiResponse<UserDetailResponse>> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const userRoles = await this.userRoleRepo.find({
      select: { roleId: true },
      where: { userId: id },
    });

    return ResponseUtil.success({
      ...toUserPageListItem(user),
      roleIds: userRoles.map((ur) => ur.roleId),
    });
  }
}
