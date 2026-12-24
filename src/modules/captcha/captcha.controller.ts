import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import {
  type CaptchaVerifyRequest,
  captchaVerifySchema,
} from './captcha.schemas.js';
import { CaptchaService } from './captcha.service.js';

@ApiTags('验证码')
@Controller('captcha')
export class CaptchaController {
  constructor(private readonly captchaService: CaptchaService) {}

  @Public()
  @Post('generate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '生成滑块拼图验证码' })
  generateCaptcha() {
    return this.captchaService.generateCaptchaResponse();
  }

  @Public()
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '校验滑块拼图验证码' })
  verifyCaptcha(
    @Body({ schema: captchaVerifySchema }) data: CaptchaVerifyRequest,
  ) {
    return this.captchaService.verifyCaptcha(data);
  }
}
