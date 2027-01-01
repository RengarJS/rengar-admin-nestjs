import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { StatusEnum } from '../../../common/constants/status.enum.js';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator.js';
import { UserEntity } from '../../user/entities/user.entity.js';
import type { CurrentUserInfo } from '../auth.types.js';
import { TokenService } from '../token.service.js';

@Injectable()
export class TokenAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: CurrentUserInfo }>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('无效的认证凭证');
    }

    const payload = await this.tokenService.verifyToken(token);
    if (!payload) {
      throw new UnauthorizedException('无效的认证凭证');
    }

    const user = await this.userRepo.findOneBy({ id: payload.id });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    if (user.status === StatusEnum.DISABLED) {
      throw new UnauthorizedException('用户已被禁用');
    }

    request.user = {
      id: payload.id,
      username: payload.username,
      token,
    };
    return true;
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token;
  }
}
