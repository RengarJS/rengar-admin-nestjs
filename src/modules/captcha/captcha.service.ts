import { randomInt } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { RedisService } from '../../redis/redis.service.js';
import { generateSliderCaptchaImages } from './captcha-image.util.js';
import type {
  CaptchaGenerateResponse,
  CaptchaVerifyRequest,
  CaptchaVerifyResponse,
} from './captcha.schemas.js';

const ID_CHARS =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CAPTCHA_KEY_PREFIX = 'captcha:';
const CAPTCHA_TOKEN_KEY_PREFIX = 'captcha:token:';
const CAPTCHA_TTL_SECONDS = 120;
const CAPTCHA_TOKEN_TTL_SECONDS = 120;
const CAPTCHA_TOLERANCE_PX = 5;
const MIN_DRAG_DURATION_MS = 150;
const MAX_DRAG_DURATION_MS = 15000;
const MIN_TRAIL_POINTS = 3;

interface StoredSliderCaptcha {
  x: number;
  y: number;
}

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

  async generateCaptcha(): Promise<CaptchaGenerateResponse> {
    const captchaId = randomString(ID_CHARS, 32);
    const slider = generateSliderCaptchaImages();

    const payload: StoredSliderCaptcha = {
      x: slider.x,
      y: slider.y,
    };

    await this.redisService.set(
      `${CAPTCHA_KEY_PREFIX}${captchaId}`,
      JSON.stringify(payload),
      CAPTCHA_TTL_SECONDS,
    );

    return {
      captchaId,
      backgroundImage: slider.backgroundImage,
      puzzleImage: slider.puzzleImage,
      width: slider.width,
      height: slider.height,
      puzzleSize: slider.puzzleSize,
      y: slider.y,
    };
  }

  async generateCaptchaResponse(): Promise<
    ApiResponse<CaptchaGenerateResponse>
  > {
    const result = await this.generateCaptcha();
    return ResponseUtil.success(result);
  }

  async verifyCaptcha(
    data: CaptchaVerifyRequest,
  ): Promise<ApiResponse<CaptchaVerifyResponse>> {
    const redisKey = `${CAPTCHA_KEY_PREFIX}${data.captchaId}`;
    const raw = await this.redisService.get(redisKey);
    if (!raw) {
      throw new BadRequestException('验证码已过期或不存在');
    }

    // Consume immediately regardless of outcome to prevent X-coordinate brute-force
    await this.redisService.delete(redisKey);

    let stored: StoredSliderCaptcha;
    try {
      stored = JSON.parse(raw) as StoredSliderCaptcha;
    } catch {
      throw new BadRequestException('验证码已过期或不存在');
    }

    const offsetDiff = Math.abs(data.x - stored.x);
    if (offsetDiff > CAPTCHA_TOLERANCE_PX) {
      throw new BadRequestException('滑块验证失败，请重试');
    }

    if (
      data.duration !== undefined &&
      (data.duration < MIN_DRAG_DURATION_MS ||
        data.duration > MAX_DRAG_DURATION_MS)
    ) {
      throw new BadRequestException('滑块验证失败，请重试');
    }

    if (data.trail !== undefined && data.trail.length < MIN_TRAIL_POINTS) {
      throw new BadRequestException('滑块验证失败，请重试');
    }

    const captchaToken = randomString(ID_CHARS, 32);
    await this.redisService.set(
      `${CAPTCHA_TOKEN_KEY_PREFIX}${captchaToken}`,
      '1',
      CAPTCHA_TOKEN_TTL_SECONDS,
    );

    return ResponseUtil.success({ captchaToken });
  }

  async consumeCaptchaToken(captchaToken: string): Promise<boolean> {
    const tokenKey = `${CAPTCHA_TOKEN_KEY_PREFIX}${captchaToken}`;
    const stored = await this.redisService.get(tokenKey);
    if (!stored) {
      throw new BadRequestException('验证码已失效，请重新验证');
    }

    await this.redisService.delete(tokenKey);
    return true;
  }
}
