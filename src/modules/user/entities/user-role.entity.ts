import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('users_roles')
export class UserRoleEntity extends BaseEntity {
  @Column({ name: 'user_id', type: 'int', nullable: false })
  userId: number;

  @Column({ name: 'role_id', type: 'int', nullable: false })
  roleId: number;
}
