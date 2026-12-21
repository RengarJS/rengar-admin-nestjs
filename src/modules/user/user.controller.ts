import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PrimaryKeyRequest,
  primaryKeySchema,
} from '../../common/schemas/base.schema.js';
import {
  type UserAddRequest,
  type UserEditRequest,
  type UserListPageRequest,
  type UserPasswordRequest,
  userAddSchema,
  userEditSchema,
  userListPageSchema,
  userPasswordSchema,
} from './user.schemas.js';
import { UserService } from './user.service.js';

@ApiTags('用户')
@ApiBearerAuth()
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('add')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '新增用户' })
  add(@Body({ schema: userAddSchema }) data: UserAddRequest) {
    return this.userService.create(data);
  }

  @Post('list/page')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '用户列表' })
  listPage(@Body({ schema: userListPageSchema }) data: UserListPageRequest) {
    return this.userService.listPage(data);
  }

  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '用户详情' })
  detail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.userService.detail(data.id);
  }

  @Post('edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '更新用户' })
  update(@Body({ schema: userEditSchema }) data: UserEditRequest) {
    return this.userService.update(data);
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '修改密码' })
  changePassword(
    @Body({ schema: userPasswordSchema }) data: UserPasswordRequest,
  ) {
    return this.userService.changePassword(data);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '删除用户' })
  remove(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.userService.remove(data.id);
  }
}
