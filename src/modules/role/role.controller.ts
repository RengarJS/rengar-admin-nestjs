import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PrimaryKeyRequest,
  primaryKeySchema,
} from '../../common/schemas/base.schema.js';
import {
  type RoleAddRequest,
  type RoleConfigApiRequest,
  type RoleConfigMenuRequest,
  type RoleEditRequest,
  type RoleListPageRequest,
  roleAddSchema,
  roleConfigApiSchema,
  roleConfigMenuSchema,
  roleEditSchema,
  roleListPageSchema,
} from './role.schemas.js';
import { RoleService } from './role.service.js';

@ApiTags('角色')
@ApiBearerAuth()
@Controller('role')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Post('add')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '新增角色' })
  add(@Body({ schema: roleAddSchema }) data: RoleAddRequest) {
    return this.roleService.add(data);
  }

  @Post('list/page')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '角色列表' })
  listPage(@Body({ schema: roleListPageSchema }) data: RoleListPageRequest) {
    return this.roleService.listPage(data);
  }

  @Post('list/enabled')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取已启用角色列表' })
  listEnabled() {
    return this.roleService.listEnabled();
  }

  @Post('config')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '角色配置菜单' })
  configRoleMenu(
    @Body({ schema: roleConfigMenuSchema }) data: RoleConfigMenuRequest,
  ) {
    return this.roleService.configMenu(data);
  }

  @Post('config/detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取角色配置详情' })
  configDetail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.roleService.configDetail(data.id);
  }

  @Post('api/config')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '角色配置接口' })
  configRoleApis(
    @Body({ schema: roleConfigApiSchema }) data: RoleConfigApiRequest,
  ) {
    return this.roleService.configApis(data);
  }

  @Post('api/config/detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取角色接口配置详情' })
  configApisDetail(
    @Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest,
  ) {
    return this.roleService.configApisDetail(data.id);
  }

  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '角色详情' })
  detail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.roleService.detail(data.id);
  }

  @Post('edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '更新角色' })
  update(@Body({ schema: roleEditSchema }) data: RoleEditRequest) {
    return this.roleService.update(data);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '删除角色' })
  remove(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.roleService.remove(data.id);
  }
}
