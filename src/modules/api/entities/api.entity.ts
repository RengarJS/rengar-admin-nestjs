import { Column, Entity, Unique } from 'typeorm';
import {
  STATUS_ENUM_DB_VALUES,
  StatusEnum,
  statusEnumTransformer,
} from '../../../common/constants/status.enum.js';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('apis')
@Unique('uq_apis_method_path', ['method', 'path'])
export class ApiEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 50, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 50, nullable: false, default: '默认分组' })
  group: string;

  @Column({ type: 'varchar', length: 16, nullable: false, default: 'POST' })
  method: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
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
