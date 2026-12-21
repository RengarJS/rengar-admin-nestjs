import { Column, Entity } from 'typeorm';
import {
  STATUS_ENUM_DB_VALUES,
  StatusEnum,
  statusEnumTransformer,
} from '../../../common/constants/status.enum.js';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('permissions')
export class PermissionEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 50, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 200, unique: true, nullable: false })
  path: string;

  @Column({
    type: 'enum',
    enum: STATUS_ENUM_DB_VALUES,
    nullable: false,
    default: 'enabled',
    transformer: statusEnumTransformer,
  })
  status: StatusEnum;
}
