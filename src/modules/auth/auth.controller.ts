import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { SkipPermission } from '../../common/decorators/skip-permission.decorator.js';
import {
  type AuthLoginRequest,
  type AuthPasswordRequest,
  authLoginSchema,
  authPasswordSchema,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import type { CurrentUserInfo } from './auth.types.js';

@ApiTags('授权')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '用户登录' })
  login(@Body({ schema: authLoginSchema }) data: AuthLoginRequest) {
    return this.authService.login(data);
  }

  @ApiBearerAuth()
  @SkipPermission()
  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '根据token获取用户详情' })
  detail(@CurrentUser() currentUser: CurrentUserInfo) {
    return this.authService.detail(currentUser);
  }

  @ApiBearerAuth()
  @SkipPermission()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '用户登出' })
  logout(@CurrentUser() currentUser: CurrentUserInfo) {
    return this.authService.logout(currentUser);
  }

  @ApiBearerAuth()
  @SkipPermission()
  @Post('password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '修改当前用户密码' })
  changePassword(
    @Body({ schema: authPasswordSchema }) data: AuthPasswordRequest,
    @CurrentUser() currentUser: CurrentUserInfo,
  ) {
    return this.authService.changePassword(data, currentUser);
  }
}
