import { z } from 'zod';

export const captchaVerifySchema = z.object({
  captchaId: z.string().min(1),
  captchaCode: z.string().min(1),
});

export type CaptchaVerifyRequest = z.infer<typeof captchaVerifySchema>;

export interface CaptchaGenerateResponse {
  captchaId: string;
  image: string;
}
