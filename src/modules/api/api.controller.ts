import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PrimaryKeyRequest,
  primaryKeySchema,
} from '../../common/schemas/base.schema.js';
import {
  type ApiAddRequest,
  type ApiEditRequest,
  type ApiListPageRequest,
  apiAddSchema,
  apiEditSchema,
  apiListPageSchema,
} from './api.schemas.js';
import { ApiService } from './api.service.js';

@ApiTags('接口')
@ApiBearerAuth()
@Controller('api')
export class ApiController {
  constructor(private readonly apiService: ApiService) {}

  @Post('add')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '新增接口' })
  add(@Body({ schema: apiAddSchema }) data: ApiAddRequest) {
    return this.apiService.create(data);
  }

  @Post('list/page')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '接口列表' })
  listPage(@Body({ schema: apiListPageSchema }) data: ApiListPageRequest) {
    return this.apiService.listPage(data);
  }

  @Post('detail')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '接口详情' })
  detail(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.apiService.detail(data.id);
  }

  @Post('edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '更新接口' })
  update(@Body({ schema: apiEditSchema }) data: ApiEditRequest) {
    return this.apiService.update(data);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '删除接口' })
  remove(@Body({ schema: primaryKeySchema }) data: PrimaryKeyRequest) {
    return this.apiService.remove(data.id);
  }

  @Post('list/enabled')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '获取启用的接口' })
  enabledList() {
    return this.apiService.listEnabled();
  }
}
