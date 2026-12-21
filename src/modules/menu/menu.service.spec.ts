import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import {
  MenuTypeEnum,
  StatusEnum,
} from '../../common/constants/status.enum.js';
import type { MenuEntity } from './entities/menu.entity.js';
import { MenuService } from './menu.service.js';

describe('MenuService', () => {
  let service: MenuService;
  let menuRepo: {
    find: ReturnType<typeof vi.fn>;
    findOneBy: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    menuRepo = {
      find: vi.fn(),
      findOneBy: vi.fn(),
      create: vi.fn((data: unknown) => data),
      save: vi.fn(async (data: unknown) => data),
      update: vi.fn(async () => ({ affected: 1 })),
      delete: vi.fn(async () => ({ affected: 1 })),
    };
    service = new MenuService(menuRepo as unknown as Repository<MenuEntity>);
  });

  it('auto-generates incremental 4-digit menu/btn codes', async () => {
    menuRepo.find.mockResolvedValueOnce([
      { code: 'menu0001' },
      { code: 'menu0009' },
    ]);
    menuRepo.findOneBy.mockResolvedValueOnce(null);

    const res = await service.add({
      name: '系统管理',
      sort: 1,
      status: StatusEnum.ENABLED,
      type: MenuTypeEnum.MENU,
      parentId: 0,
      permissionId: null,
    });

    expect(res).toEqual({ code: '000000', message: 'success', data: true });
    expect(menuRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'menu0010' }),
    );
  });

  it('builds nested menu tree ordered by sort', async () => {
    const now = new Date('2025-11-27T15:00:00.000Z');
    menuRepo.find.mockResolvedValueOnce([
      {
        id: 2,
        name: '用户管理',
        sort: 2,
        status: StatusEnum.ENABLED,
        type: MenuTypeEnum.MENU,
        parentId: 1,
        code: 'menu0002',
        permissionId: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 1,
        name: '系统管理',
        sort: 1,
        status: StatusEnum.ENABLED,
        type: MenuTypeEnum.MENU,
        parentId: 0,
        code: 'menu0001',
        permissionId: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await service.tree();
    expect(res.data).toHaveLength(1);
    expect(res.data![0].id).toBe(1);
    expect(res.data![0].children).toHaveLength(1);
    expect(res.data![0].children![0].id).toBe(2);
    expect(res.data![0].children![0].children).toBeNull();
  });

  it('prevents deleting a menu that has child menus', async () => {
    menuRepo.findOneBy.mockResolvedValueOnce({ id: 1 });
    menuRepo.find.mockResolvedValueOnce([{ id: 2 }]);

    await expect(service.remove(1)).rejects.toThrow(
      new BadRequestException('菜单下有子菜单，不能删除'),
    );
  });

  it('throws 404 when menu does not exist', async () => {
    menuRepo.findOneBy.mockResolvedValueOnce(null);
    await expect(service.detail(999)).rejects.toThrow(
      new NotFoundException('菜单不存在'),
    );
  });
});
