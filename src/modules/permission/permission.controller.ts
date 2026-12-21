import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PrimaryKeyRequest,
  primaryKeySchema,
} from '../../common/schemas/base.schema.js';
import {
  type PermissionAddRequest,
  type PermissionEditRequest,
  type PermissionListPageRequest,
  permissionAddSchema,
  permissionEditSchema,
  permissionListPageSchema,
} from './permission.schemas.js';
import { PermissionService } from './permission.service.js';

@ApiTags('权限')
@ApiBearerAuth()
@Controller('permission')
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Post('add')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '新增权限' })
  add(@Body({ schema: permissionAddSchema }) data: PermissionAddRequest) {
    return this.permissionService.create(data);
  }

  @Post('list/page')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '权限列表' })
  listPage(
    @Body({ schema: permissionListPageSchema }) data: PermissionListPageRequest,
  ) {
    return this.permissionService.listPage(data);
  }

  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '权限详情' })
  detail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.permissionService.detail(data.id);
  }

  @Post('edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '更新权限' })
  update(@Body({ schema: permissionEditSchema }) data: PermissionEditRequest) {
    return this.permissionService.update(data);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '删除权限' })
  remove(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.permissionService.remove(data.id);
  }

  @Post('list/enabled')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取启用的权限' })
  enabledList() {
    return this.permissionService.listEnabled();
  }
}
