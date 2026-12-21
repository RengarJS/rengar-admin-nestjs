import { z } from 'zod';

export const authLoginSchema = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(6).max(24),
  captchaId: z.string().min(1),
  captchaCode: z.string().min(1),
});

export type AuthLoginRequest = z.infer<typeof authLoginSchema>;

export const authPasswordSchema = z.object({
  oldPassword: z.string().min(6).max(24),
  newPassword: z.string().min(6).max(24),
});

export type AuthPasswordRequest = z.infer<typeof authPasswordSchema>;

export interface AuthLoginResponse {
  token: string;
}

export interface AuthDetailResponse {
  id: number;
  username: string;
  codes: string[];
}
