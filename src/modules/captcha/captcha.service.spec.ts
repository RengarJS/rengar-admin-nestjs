import { BadRequestException } from '@nestjs/common';
import type { RedisService } from '../../redis/redis.service.js';
import {
  PUZZLE_SIZE,
  SLIDER_HEIGHT,
  SLIDER_MAX_X,
  SLIDER_MAX_Y,
  SLIDER_MIN_X,
  SLIDER_MIN_Y,
  SLIDER_WIDTH,
} from './captcha-image.util.js';
import { CaptchaService } from './captcha.service.js';

describe('CaptchaService (slider puzzle)', () => {
  let service: CaptchaService;
  let store: Map<string, string>;
  let redisMock: Pick<RedisService, 'set' | 'get' | 'delete'>;

  beforeEach(() => {
    store = new Map();
    redisMock = {
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value);
        return true;
      }),
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      delete: vi.fn(async (...keys: string[]) => {
        let deleted = false;
        for (const k of keys) {
          deleted = store.delete(k) || deleted;
        }
        return deleted;
      }),
    };
    service = new CaptchaService(redisMock as unknown as RedisService);
  });

  it('generates a 32-char captchaId and valid slider background & puzzle PNGs', async () => {
    const res = await service.generateCaptchaResponse();
    expect(res.code).toBe('000000');
    expect(res.message).toBe('success');

    const data = res.data!;
    expect(data.captchaId).toHaveLength(32);
    expect(data.width).toBe(SLIDER_WIDTH);
    expect(data.height).toBe(SLIDER_HEIGHT);
    expect(data.puzzleSize).toBe(PUZZLE_SIZE);
    expect(data.y).toBeGreaterThanOrEqual(SLIDER_MIN_Y);
    expect(data.y).toBeLessThanOrEqual(SLIDER_MAX_Y);
    expect(data.backgroundImage).toMatch(/^data:image\/png;base64,/);
    expect(data.puzzleImage).toMatch(/^data:image\/png;base64,/);

    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const bgBytes = Buffer.from(
      data.backgroundImage.replace('data:image/png;base64,', ''),
      'base64',
    );
    const puzzleBytes = Buffer.from(
      data.puzzleImage.replace('data:image/png;base64,', ''),
      'base64',
    );
    expect(bgBytes.subarray(0, 8)).toEqual(pngHeader);
    expect(puzzleBytes.subarray(0, 8)).toEqual(pngHeader);

    const stored = JSON.parse(store.get(`captcha:${data.captchaId}`)!) as {
      x: number;
      y: number;
    };
    expect(stored.x).toBeGreaterThanOrEqual(SLIDER_MIN_X);
    expect(stored.x).toBeLessThanOrEqual(SLIDER_MAX_X);
    expect(stored.y).toBe(data.y);
  });

  it('verifies slider within tolerance, issues one-time captchaToken, and consumes captchaId', async () => {
    const generated = await service.generateCaptcha();
    const stored = JSON.parse(store.get(`captcha:${generated.captchaId}`)!) as {
      x: number;
      y: number;
    };

    const verifyRes = await service.verifyCaptcha({
      captchaId: generated.captchaId,
      x: stored.x + 4,
      duration: 620,
      trail: [
        { x: 0, y: 0, t: 0 },
        { x: Math.round(stored.x / 2), y: 2, t: 300 },
        { x: stored.x + 4, y: 1, t: 620 },
      ],
    });
    expect(verifyRes.code).toBe('000000');
    const captchaToken = verifyRes.data!.captchaToken;
    expect(captchaToken).toHaveLength(32);
    expect(store.has(`captcha:${generated.captchaId}`)).toBe(false);

    // Reusing captchaId must fail
    await expect(
      service.verifyCaptcha({
        captchaId: generated.captchaId,
        x: stored.x,
      }),
    ).rejects.toThrow(new BadRequestException('验证码已过期或不存在'));

    // Consuming captchaToken works once and fails on replay
    await expect(service.consumeCaptchaToken(captchaToken)).resolves.toBe(true);
    await expect(service.consumeCaptchaToken(captchaToken)).rejects.toThrow(
      new BadRequestException('验证码已失效，请重新验证'),
    );
  });

  it('immediately deletes captchaId on wrong position to prevent brute-force', async () => {
    const generated = await service.generateCaptcha();
    const stored = JSON.parse(store.get(`captcha:${generated.captchaId}`)!) as {
      x: number;
    };

    await expect(
      service.verifyCaptcha({
        captchaId: generated.captchaId,
        x: stored.x + 25,
        duration: 500,
      }),
    ).rejects.toThrow(new BadRequestException('滑块验证失败，请重试'));

    expect(store.has(`captcha:${generated.captchaId}`)).toBe(false);
  });

  it('rejects abnormally short drag duration', async () => {
    const generated = await service.generateCaptcha();
    const stored = JSON.parse(store.get(`captcha:${generated.captchaId}`)!) as {
      x: number;
    };

    await expect(
      service.verifyCaptcha({
        captchaId: generated.captchaId,
        x: stored.x,
        duration: 50,
      }),
    ).rejects.toThrow(new BadRequestException('滑块验证失败，请重试'));
    expect(store.has(`captcha:${generated.captchaId}`)).toBe(false);
  });
});
