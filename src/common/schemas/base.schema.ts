import { z } from 'zod';
import { StatusEnum } from '../constants/status.enum.js';

export const statusEnumSchema = z.nativeEnum(StatusEnum);

export const primaryKeySchema = z.object({
  id: z.number().int(),
});

export type PrimaryKeyRequest = z.infer<typeof primaryKeySchema>;

export const basePageSchema = z.object({
  current: z.number().int().min(1),
  size: z.number().int().min(1),
});

export type BasePageRequest = z.infer<typeof basePageSchema>;
