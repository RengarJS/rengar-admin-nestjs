import { Column, Entity } from 'typeorm';
import {
  MENU_TYPE_ENUM_DB_VALUES,
  MenuTypeEnum,
  menuTypeEnumTransformer,
  STATUS_ENUM_DB_VALUES,
  StatusEnum,
  statusEnumTransformer,
} from '../../../common/constants/status.enum.js';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('menus')
export class MenuEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 50, nullable: false })
  name: string;

  @Column({ type: 'int', nullable: false, default: 1 })
  sort: number;

  @Column({
    type: 'enum',
    enum: STATUS_ENUM_DB_VALUES,
    nullable: false,
    default: 'enabled',
    transformer: statusEnumTransformer,
  })
  status: StatusEnum;

  @Column({
    type: 'enum',
    enum: MENU_TYPE_ENUM_DB_VALUES,
    nullable: false,
    transformer: menuTypeEnumTransformer,
  })
  type: MenuTypeEnum;

  @Column({ name: 'parent_id', type: 'int', nullable: false })
  parentId: number;

  @Column({ type: 'varchar', length: 50, unique: true, nullable: false })
  code: string;

  @Column({ name: 'permission_id', type: 'int', nullable: true })
  permissionId: number | null;
}
