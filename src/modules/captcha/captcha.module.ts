import { Module } from '@nestjs/common';
import { RedisModule } from '../../redis/redis.module.js';
import { CaptchaController } from './captcha.controller.js';
import { CaptchaService } from './captcha.service.js';

@Module({
  imports: [RedisModule],
  controllers: [CaptchaController],
  providers: [CaptchaService],
  exports: [CaptchaService],
})
export class CaptchaModule {}
