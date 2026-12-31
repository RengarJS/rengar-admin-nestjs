import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '../../redis/redis.module.js';
import { ApiEntity } from '../api/entities/api.entity.js';
import { CaptchaModule } from '../captcha/captcha.module.js';
import { MenuEntity } from '../menu/entities/menu.entity.js';
import { RoleApiEntity } from '../role/entities/role-api.entity.js';
import { RoleMenuEntity } from '../role/entities/role-menu.entity.js';
import { RoleEntity } from '../role/entities/role.entity.js';
import { UserRoleEntity } from '../user/entities/user-role.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ApiAuthGuard } from './guards/api-auth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { PasswordCryptoService } from './password-crypto.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    JwtModule.register({}),
    RedisModule,
    CaptchaModule,
    TypeOrmModule.forFeature([
      UserEntity,
      UserRoleEntity,
      RoleEntity,
      RoleMenuEntity,
      RoleApiEntity,
      MenuEntity,
      ApiEntity,
    ]),
  ],
  controllers: [AuthController],
  providers: [
    TokenService,
    PasswordCryptoService,
    AuthService,
    JwtAuthGuard,
    ApiAuthGuard,
    {
      provide: APP_GUARD,
      useExisting: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: ApiAuthGuard,
    },
  ],
  exports: [TokenService, PasswordCryptoService],
})
export class AuthModule {}
