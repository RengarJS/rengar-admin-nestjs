import { z } from 'zod';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  basePageSchema,
  statusEnumSchema,
} from '../../common/schemas/base.schema.js';

export const roleAddSchema = z.object({
  name: z.string().min(2).max(20),
  status: statusEnumSchema.default(StatusEnum.ENABLED),
  sort: z.number().int().default(1),
});

export type RoleAddRequest = z.infer<typeof roleAddSchema>;

export const roleEditSchema = roleAddSchema.extend({
  id: z.number().int(),
});

export type RoleEditRequest = z.infer<typeof roleEditSchema>;

export const roleListPageSchema = basePageSchema.extend({
  name: z.string().nullable().optional(),
});

export type RoleListPageRequest = z.infer<typeof roleListPageSchema>;

export const roleConfigMenuSchema = z.object({
  id: z.number().int(),
  menuIds: z.array(z.number().int()),
});

export type RoleConfigMenuRequest = z.infer<typeof roleConfigMenuSchema>;

export const roleApiItemSchema = z.object({
  method: z
    .string()
    .trim()
    .min(3)
    .max(16)
    .transform((v) => v.toUpperCase()),
  path: z.string().min(1).max(200),
});

export type RoleApiItem = z.infer<typeof roleApiItemSchema>;

export const roleConfigApiSchema = z.object({
  id: z.number().int(),
  apis: z.array(roleApiItemSchema),
});

export type RoleConfigApiRequest = z.infer<typeof roleConfigApiSchema>;

export interface RoleDetailResponse {
  id: number;
  name: string;
  status: StatusEnum;
  sort: number;
  createdAt: Date;
  updatedAt: Date;
}
