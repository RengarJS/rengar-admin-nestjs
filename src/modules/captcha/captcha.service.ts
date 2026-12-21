import { randomInt } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { RedisService } from '../../redis/redis.service.js';
import { generateCaptchaPngBase64 } from './captcha-image.util.js';
import type { CaptchaGenerateResponse } from './captcha.schemas.js';

const CAPTCHA_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const ID_CHARS =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CAPTCHA_TTL_SECONDS = 300;

function randomString(charset: string, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += charset[randomInt(0, charset.length)];
  }
  return out;
}

@Injectable()
export class CaptchaService {
  constructor(private readonly redisService: RedisService) {}

  async generateCaptcha(): Promise<{ captchaId: string; image: string }> {
    const captchaText = randomString(CAPTCHA_CHARS, 4);
    const captchaId = randomString(ID_CHARS, 32);
    const image = generateCaptchaPngBase64(captchaText);

    await this.redisService.set(
      `captcha:${captchaId}`,
      captchaText.toLowerCase(),
      CAPTCHA_TTL_SECONDS,
    );

    return { captchaId, image };
  }

  async generateCaptchaResponse(): Promise<
    ApiResponse<CaptchaGenerateResponse>
  > {
    const result = await this.generateCaptcha();
    return ResponseUtil.success(result);
  }

  async verifyCaptcha(
    captchaId: string,
    userInput: string,
  ): Promise<ApiResponse<boolean>> {
    const storedCaptcha = await this.redisService.get(`captcha:${captchaId}`);
    if (!storedCaptcha) {
      throw new BadRequestException('验证码已过期或不存在');
    }

    if (storedCaptcha !== userInput.toLowerCase()) {
      throw new BadRequestException('验证码错误');
    }

    await this.redisService.delete(`captcha:${captchaId}`);
    return ResponseUtil.success(true);
  }
}
