import { z } from 'zod';
import {
  MenuTypeEnum,
  StatusEnum,
} from '../../common/constants/status.enum.js';
import { statusEnumSchema } from '../../common/schemas/base.schema.js';

export const menuTypeEnumSchema = z.nativeEnum(MenuTypeEnum);

export const menuAddSchema = z.object({
  name: z.string().max(50),
  sort: z.number().int().default(1),
  status: statusEnumSchema.default(StatusEnum.ENABLED),
  type: menuTypeEnumSchema,
  parentId: z.number().int(),
  permissionId: z.number().int().nullable().optional().default(null),
});

export type MenuAddRequest = z.infer<typeof menuAddSchema>;

export const menuEditSchema = menuAddSchema.extend({
  id: z.number().int(),
});

export type MenuEditRequest = z.infer<typeof menuEditSchema>;

export const menuButtonListSchema = z.object({
  parentId: z.number().int(),
});

export type MenuButtonListRequest = z.infer<typeof menuButtonListSchema>;

export interface MenuButtonListResponse {
  id: number;
  name: string;
  sort: number;
  status: StatusEnum;
  type: MenuTypeEnum;
  parentId: number;
  code: string;
  permissionId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MenuTreeResponse {
  id: number;
  name: string;
  sort: number;
  status: StatusEnum;
  type: MenuTypeEnum;
  parentId: number;
  code: string;
  permissionId: number | null;
  createdAt: Date;
  updatedAt: Date;
  children: MenuTreeResponse[] | null;
}

export interface MenuDetailResponse {
  id: number;
  name: string;
  sort: number;
  status: StatusEnum;
  type: MenuTypeEnum;
  parentId: number;
  permissionId: number | null;
  createdAt: Date;
  updatedAt: Date;
}
