import { Column, Entity } from 'typeorm';
import {
  STATUS_ENUM_DB_VALUES,
  StatusEnum,
  statusEnumTransformer,
} from '../../../common/constants/status.enum.js';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('users')
export class UserEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 20, unique: true, nullable: false })
  username: string;

  @Column({ type: 'varchar', length: 128, nullable: false })
  password: string;

  @Column({
    type: 'enum',
    enum: STATUS_ENUM_DB_VALUES,
    nullable: false,
    default: 'enabled',
    transformer: statusEnumTransformer,
  })
  status: StatusEnum;
}
