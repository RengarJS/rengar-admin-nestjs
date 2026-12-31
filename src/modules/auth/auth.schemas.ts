import { z } from 'zod';

export const authLoginSchema = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(1).max(2048),
  captchaToken: z.string().min(1),
});

export type AuthLoginRequest = z.infer<typeof authLoginSchema>;

export const authPasswordSchema = z.object({
  oldPassword: z.string().min(1).max(2048),
  newPassword: z.string().min(1).max(2048),
});

export type AuthPasswordRequest = z.infer<typeof authPasswordSchema>;

export interface AuthPublicKeyResponse {
  publicKey: string;
}

export interface AuthLoginResponse {
  token: string;
}

export interface AuthDetailResponse {
  id: number;
  username: string;
  codes: string[];
}
