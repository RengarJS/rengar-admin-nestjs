import type { ValueTransformer } from 'typeorm';

export enum StatusEnum {
  DISABLED = 0,
  ENABLED = 1,
}

export enum MenuTypeEnum {
  MENU = 1,
  BUTTON = 2,
}

export const ADMIN_ROLE_ID = 1;

export const STATUS_ENUM_DB_VALUES = ['disabled', 'enabled'] as const;
export type StatusDbValue = (typeof STATUS_ENUM_DB_VALUES)[number];

export const MENU_TYPE_ENUM_DB_VALUES = ['menu', 'button'] as const;
export type MenuTypeDbValue = (typeof MENU_TYPE_ENUM_DB_VALUES)[number];

export function toStatusDbValue(
  value: StatusEnum | StatusDbValue,
): StatusDbValue {
  if (value === 'disabled' || value === 'enabled') {
    return value;
  }
  return value === StatusEnum.ENABLED ? 'enabled' : 'disabled';
}

export function fromStatusDbValue(
  value: StatusDbValue | StatusEnum,
): StatusEnum {
  if (typeof value === 'number') {
    return value as StatusEnum;
  }
  return value === 'enabled' ? StatusEnum.ENABLED : StatusEnum.DISABLED;
}

export function toMenuTypeDbValue(
  value: MenuTypeEnum | MenuTypeDbValue,
): MenuTypeDbValue {
  if (value === 'menu' || value === 'button') {
    return value;
  }
  return value === MenuTypeEnum.MENU ? 'menu' : 'button';
}

export function fromMenuTypeDbValue(
  value: MenuTypeDbValue | MenuTypeEnum,
): MenuTypeEnum {
  if (typeof value === 'number') {
    return value as MenuTypeEnum;
  }
  return value === 'menu' ? MenuTypeEnum.MENU : MenuTypeEnum.BUTTON;
}

export const statusEnumTransformer: ValueTransformer = {
  to(
    value: StatusEnum | StatusDbValue | undefined | null,
  ): StatusDbValue | undefined | null {
    if (value === undefined || value === null) {
      return value;
    }
    return toStatusDbValue(value);
  },
  from(
    value: StatusDbValue | StatusEnum | undefined | null,
  ): StatusEnum | undefined | null {
    if (value === undefined || value === null) {
      return value;
    }
    return fromStatusDbValue(value);
  },
};

export const menuTypeEnumTransformer: ValueTransformer = {
  to(
    value: MenuTypeEnum | MenuTypeDbValue | undefined | null,
  ): MenuTypeDbValue | undefined | null {
    if (value === undefined || value === null) {
      return value;
    }
    return toMenuTypeDbValue(value);
  },
  from(
    value: MenuTypeDbValue | MenuTypeEnum | undefined | null,
  ): MenuTypeEnum | undefined | null {
    if (value === undefined || value === null) {
      return value;
    }
    return fromMenuTypeDbValue(value);
  },
};
