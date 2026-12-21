import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity.js';

@Entity('roles_menus')
export class RoleMenuEntity extends BaseEntity {
  @Column({ name: 'role_id', type: 'int', nullable: false })
  roleId: number;

  @Column({ name: 'menu_id', type: 'int', nullable: false })
  menuId: number;
}
