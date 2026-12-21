import { z } from 'zod';
import { StatusEnum } from '../../common/constants/status.enum.js';
import {
  basePageSchema,
  statusEnumSchema,
} from '../../common/schemas/base.schema.js';

export const userAddSchema = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(6).max(128),
  status: statusEnumSchema.default(StatusEnum.ENABLED),
  roleIds: z.array(z.number().int()).default([]),
});

export type UserAddRequest = z.infer<typeof userAddSchema>;

export const userEditSchema = z.object({
  id: z.number().int(),
  username: z.string().min(3).max(20).nullable().optional(),
  status: statusEnumSchema.nullable().optional(),
  roleIds: z.array(z.number().int()).default([]),
});

export type UserEditRequest = z.infer<typeof userEditSchema>;

export const userPasswordSchema = z
  .object({
    id: z.number().int(),
    newPassword: z.string().min(6).max(128),
    confirmPassword: z.string().min(6).max(128),
  })
  .refine((data) => data.confirmPassword === data.newPassword, {
    message: '两次输入的密码不一致',
    path: ['confirmPassword'],
  });

export type UserPasswordRequest = z.infer<typeof userPasswordSchema>;

export const userListPageSchema = basePageSchema.extend({
  username: z.string().nullable().optional(),
});

export type UserListPageRequest = z.infer<typeof userListPageSchema>;

export interface UserPageListItem {
  id: number;
  username: string;
  status: StatusEnum;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDetailResponse extends UserPageListItem {
  roleIds: number[];
}
