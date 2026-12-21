import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PrimaryKeyRequest,
  primaryKeySchema,
} from '../../common/schemas/base.schema.js';
import {
  type MenuAddRequest,
  type MenuButtonListRequest,
  type MenuEditRequest,
  menuAddSchema,
  menuButtonListSchema,
  menuEditSchema,
} from './menu.schemas.js';
import { MenuService } from './menu.service.js';

@ApiTags('菜单')
@ApiBearerAuth()
@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Post('add')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '新增菜单' })
  add(@Body({ schema: menuAddSchema }) data: MenuAddRequest) {
    return this.menuService.add(data);
  }

  @Post('tree')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '菜单树' })
  tree() {
    return this.menuService.tree();
  }

  @Post('edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '更新菜单' })
  update(@Body({ schema: menuEditSchema }) data: MenuEditRequest) {
    return this.menuService.update(data);
  }

  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '菜单详情' })
  detail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.menuService.detail(data.id);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '删除菜单' })
  remove(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.menuService.remove(data.id);
  }

  @Post('button/list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '根据菜单ID查询子按钮' })
  buttonList(
    @Body({ schema: menuButtonListSchema }) data: MenuButtonListRequest,
  ) {
    return this.menuService.buttons(data);
  }

  @Post('button/tree/enabled')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取已启用的菜单按钮树' })
  buttonTreeEnabled() {
    return this.menuService.enabledTree();
  }
}
