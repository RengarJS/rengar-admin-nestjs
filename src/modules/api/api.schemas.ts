import { z } from 'zod';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  basePageSchema,
  statusEnumSchema,
} from '../../common/schemas/base.schema.js';

const httpMethodSchema = z
  .string()
  .trim()
  .min(3)
  .max(16)
  .transform((v) => v.toUpperCase());

export const apiAddSchema = z.object({
  name: z.string().max(50),
  group: z.string().trim().min(1).max(50).default('默认分组'),
  method: httpMethodSchema.default('POST'),
  path: z.string().min(1).max(200),
  status: statusEnumSchema.default(StatusEnum.ENABLED),
});

export type ApiAddRequest = z.infer<typeof apiAddSchema>;

export const apiEditSchema = apiAddSchema.extend({
  id: z.number().int(),
});

export type ApiEditRequest = z.infer<typeof apiEditSchema>;

export const apiListPageSchema = basePageSchema.extend({
  name: z.string().nullable().optional(),
  group: z.string().nullable().optional(),
  method: z
    .string()
    .nullable()
    .optional()
    .transform((v) => {
      if (v === undefined || v === null) return v;
      const cleaned = v.trim().toUpperCase();
      return cleaned || null;
    }),
  path: z.string().nullable().optional(),
  status: statusEnumSchema.nullable().optional(),
});

export type ApiListPageRequest = z.infer<typeof apiListPageSchema>;

export interface ApiDetailResponse {
  id: number;
  name: string;
  group: string;
  method: string;
  path: string;
  status: StatusEnum;
  createdAt: Date;
  updatedAt: Date;
}
