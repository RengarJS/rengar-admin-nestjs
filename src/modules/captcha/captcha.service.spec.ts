import { BadRequestException } from '@nestjs/common';
import type { RedisService } from '../../redis/redis.service.js';
import { CaptchaService } from './captcha.service.js';

describe('CaptchaService', () => {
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

  it('generates a 32-char captchaId and valid base64 PNG image', async () => {
    const res = await service.generateCaptchaResponse();
    expect(res.code).toBe('000000');
    expect(res.message).toBe('success');
    expect(res.data?.captchaId).toHaveLength(32);
    expect(res.data?.image).toMatch(/^data:image\/png;base64,/);

    const pngBytes = Buffer.from(
      res.data!.image.replace('data:image/png;base64,', ''),
      'base64',
    );
    // PNG magic header
    expect(pngBytes.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );

    const storedCode = store.get(`captcha:${res.data!.captchaId}`);
    expect(storedCode).toMatch(/^[a-z0-9]{4}$/);
  });

  it('verifies captcha case-insensitively and deletes it after success', async () => {
    const generated = await service.generateCaptcha();
    const storedCode = store.get(`captcha:${generated.captchaId}`)!;

    const verifyRes = await service.verifyCaptcha(
      generated.captchaId,
      storedCode.toUpperCase(),
    );
    expect(verifyRes).toEqual({
      code: '000000',
      message: 'success',
      data: true,
    });

    // One-time use: second verification must fail
    await expect(
      service.verifyCaptcha(generated.captchaId, storedCode),
    ).rejects.toThrow(new BadRequestException('验证码已过期或不存在'));
  });

  it('throws on wrong captcha code without deleting stored captcha', async () => {
    const generated = await service.generateCaptcha();
    await expect(
      service.verifyCaptcha(generated.captchaId, 'XXXX_WRONG'),
    ).rejects.toThrow(new BadRequestException('验证码错误'));
    expect(store.has(`captcha:${generated.captchaId}`)).toBe(true);
  });
});
