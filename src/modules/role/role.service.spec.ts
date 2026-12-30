import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { DataSource, Repository } from 'typeorm';
import { StatusEnum } from '../../common/constants/status.enum.js';
import type { RoleApiEntity } from './entities/role-api.entity.js';
import type { RoleMenuEntity } from './entities/role-menu.entity.js';
import type { RoleEntity } from './entities/role.entity.js';
import { RoleService } from './role.service.js';

describe('RoleService', () => {
  let service: RoleService;
  let roleRepo: {
    findOneBy: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
    findAndCount: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let roleMenuRepo: { find: ReturnType<typeof vi.fn> };
  let roleApiRepo: { find: ReturnType<typeof vi.fn> };
  let dataSource: { transaction: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    roleRepo = {
      findOneBy: vi.fn(),
      findOne: vi.fn(),
      find: vi.fn(),
      findAndCount: vi.fn(),
      create: vi.fn((d: unknown) => d),
      save: vi.fn(async (d: unknown) => d),
      update: vi.fn(async () => ({ affected: 1 })),
      delete: vi.fn(async () => ({ affected: 1 })),
    };
    roleMenuRepo = { find: vi.fn() };
    roleApiRepo = { find: vi.fn() };
    dataSource = { transaction: vi.fn() };
    service = new RoleService(
      roleRepo as unknown as Repository<RoleEntity>,
      roleMenuRepo as unknown as Repository<RoleMenuEntity>,
      roleApiRepo as unknown as Repository<RoleApiEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('protects admin role from edit, delete, menu config, and api config', async () => {
    const adminRole = {
      id: 1,
      name: '超级管理员',
      isAdmin: true,
      status: StatusEnum.ENABLED,
      sort: 1,
    };
    roleRepo.findOneBy.mockResolvedValue(adminRole);

    await expect(
      service.update({
        id: 1,
        name: '新名称',
        status: StatusEnum.ENABLED,
        sort: 1,
      }),
    ).rejects.toThrow(new BadRequestException('不能修改管理员角色'));

    await expect(service.remove(1)).rejects.toThrow(
      new BadRequestException('不能删除管理员角色'),
    );

    await expect(
      service.configMenu({ id: 1, menuIds: [1, 2] }),
    ).rejects.toThrow(new BadRequestException('管理员角色禁止修改'));

    await expect(
      service.configApis({
        id: 1,
        apis: [{ method: 'POST', path: '/user/list/page' }],
      }),
    ).rejects.toThrow(new BadRequestException('管理员角色禁止修改'));
  });

  it('returns 404 when querying nonexistent role detail', async () => {
    roleRepo.findOneBy.mockResolvedValueOnce(null);
    await expect(service.detail(42)).rejects.toThrow(
      new NotFoundException('角色不存在'),
    );
  });
});
