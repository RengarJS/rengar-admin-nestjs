import { Column, Entity } from 'typeorm';
import {
  STATUS_ENUM_DB_VALUES,
  StatusEnum,
  statusEnumTransformer,
} from '../../../common/constants/status.enum.js';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('roles')
export class RoleEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 20, unique: true, nullable: false })
  name: string;

  @Column({
    type: 'enum',
    enum: STATUS_ENUM_DB_VALUES,
    nullable: false,
    default: 'enabled',
    transformer: statusEnumTransformer,
  })
  status: StatusEnum;

  @Column({ type: 'int', nullable: false, default: 1 })
  sort: number;

  @Column({
    name: 'is_admin',
    type: 'boolean',
    nullable: false,
    default: false,
  })
  isAdmin: boolean;
}
