import { z } from 'zod';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  basePageSchema,
  statusEnumSchema,
} from '../../common/schemas/base.schema.js';

export const permissionAddSchema = z.object({
  name: z.string().max(50),
  path: z.string().min(3).max(200),
  status: statusEnumSchema.default(StatusEnum.ENABLED),
});

export type PermissionAddRequest = z.infer<typeof permissionAddSchema>;

export const permissionEditSchema = permissionAddSchema.extend({
  id: z.number().int(),
});

export type PermissionEditRequest = z.infer<typeof permissionEditSchema>;

export const permissionListPageSchema = basePageSchema.extend({
  name: z.string().nullable().optional(),
  path: z.string().nullable().optional(),
  status: statusEnumSchema.nullable().optional(),
});

export type PermissionListPageRequest = z.infer<
  typeof permissionListPageSchema
>;

export interface PermissionDetailResponse {
  id: number;
  name: string;
  path: string;
  status: StatusEnum;
  createdAt: Date;
  updatedAt: Date;
}
