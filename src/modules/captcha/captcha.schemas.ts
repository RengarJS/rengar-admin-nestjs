import { z } from 'zod';

export const captchaTrailPointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  t: z.number().finite().min(0),
});

export const captchaVerifySchema = z.object({
  captchaId: z.string().min(1),
  x: z.number().finite(),
  duration: z.number().finite().min(0).optional(),
  trail: z.array(captchaTrailPointSchema).max(500).optional(),
});

export type CaptchaTrailPoint = z.infer<typeof captchaTrailPointSchema>;
export type CaptchaVerifyRequest = z.infer<typeof captchaVerifySchema>;

export interface CaptchaGenerateResponse {
  captchaId: string;
  backgroundImage: string;
  puzzleImage: string;
  width: number;
  height: number;
  puzzleSize: number;
  y: number;
}

export interface CaptchaVerifyResponse {
  captchaToken: string;
}
