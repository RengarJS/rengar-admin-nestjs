import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('roles_apis')
@Unique('uq_roles_apis_role_method_path', ['roleId', 'apiMethod', 'apiPath'])
@Index('idx_roles_apis_role_id', ['roleId'])
export class RoleApiEntity extends BaseEntity {
  @Column({ name: 'role_id', type: 'int', nullable: false })
  roleId: number;

  @Column({
    name: 'api_method',
    type: 'varchar',
    length: 16,
    nullable: false,
    default: 'POST',
  })
  apiMethod: string;

  @Column({ name: 'api_path', type: 'varchar', length: 200, nullable: false })
  apiPath: string;
}
