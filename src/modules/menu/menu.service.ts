import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import {
  MenuTypeEnum,
  StatusEnum,
} from '../../common/constants/status.enum.js';
import {
  type ApiResponse,
  ResponseUtil,
} from '../../common/utils/response.util.js';
import { MenuEntity } from './entities/menu.entity.js';
import type {
  MenuAddRequest,
  MenuButtonListRequest,
  MenuButtonListResponse,
  MenuDetailResponse,
  MenuEditRequest,
  MenuTreeResponse,
} from './menu.schemas.js';

function toMenuDetail(menu: MenuEntity): MenuDetailResponse {
  return {
    id: menu.id,
    name: menu.name,
    sort: menu.sort,
    status: menu.status,
    type: menu.type,
    parentId: menu.parentId,
    permissionId: menu.permissionId ?? null,
    createdAt: menu.createdAt,
    updatedAt: menu.updatedAt,
  };
}

function toMenuButtonItem(menu: MenuEntity): MenuButtonListResponse {
  return {
    id: menu.id,
    name: menu.name,
    sort: menu.sort,
    status: menu.status,
    type: menu.type,
    parentId: menu.parentId,
    code: menu.code,
    permissionId: menu.permissionId ?? null,
    createdAt: menu.createdAt,
    updatedAt: menu.updatedAt,
  };
}

@Injectable()
export class MenuService {
  constructor(
    @InjectRepository(MenuEntity)
    private readonly menuRepo: Repository<MenuEntity>,
  ) {}

  async add(data: MenuAddRequest): Promise<ApiResponse<boolean>> {
    const code = await this.generateUniqueCode(data.type);

    const existingMenu = await this.menuRepo.findOneBy({ code });
    if (existingMenu) {
      throw new BadRequestException(`Code '${code}' 已存在`);
    }

    const menu = this.menuRepo.create({
      name: data.name,
      sort: data.sort,
      status: data.status,
      type: data.type,
      parentId: data.parentId,
      permissionId: data.permissionId ?? null,
      code,
    });
    await this.menuRepo.save(menu);
    return ResponseUtil.success(true);
  }

  async update(data: MenuEditRequest): Promise<ApiResponse<boolean>> {
    const menu = await this.menuRepo.findOneBy({ id: data.id });
    if (!menu) {
      throw new NotFoundException('菜单不存在');
    }

    // Protect `code` from modification
    await this.menuRepo.update(
      { id: data.id },
      {
        name: data.name,
        sort: data.sort,
        status: data.status,
        type: data.type,
        parentId: data.parentId,
        permissionId: data.permissionId ?? null,
      },
    );
    return ResponseUtil.success(true);
  }

  async detail(id: number): Promise<ApiResponse<MenuDetailResponse>> {
    const menu = await this.menuRepo.findOneBy({ id });
    if (!menu) {
      throw new NotFoundException('菜单不存在');
    }
    return ResponseUtil.success(toMenuDetail(menu));
  }

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const menu = await this.menuRepo.findOneBy({ id });
    if (!menu) {
      throw new NotFoundException('菜单不存在');
    }

    const subMenus = await this.menuRepo.find({
      select: { id: true },
      where: { parentId: id },
    });
    if (subMenus.length > 0) {
      throw new BadRequestException('菜单下有子菜单，不能删除');
    }

    await this.menuRepo.delete({ id });
    return ResponseUtil.success(true);
  }

  async tree(): Promise<ApiResponse<MenuTreeResponse[]>> {
    const allMenus = await this.menuRepo.find({
      where: { type: MenuTypeEnum.MENU },
      order: { parentId: 'ASC', sort: 'ASC' },
    });
    return ResponseUtil.success(this.buildMenuTree(allMenus));
  }

  async enabledTree(): Promise<ApiResponse<MenuTreeResponse[]>> {
    const allMenus = await this.menuRepo.find({
      where: { status: StatusEnum.ENABLED },
      order: { parentId: 'ASC', sort: 'ASC' },
    });
    return ResponseUtil.success(this.buildMenuTree(allMenus));
  }

  async buttons(
    data: MenuButtonListRequest,
  ): Promise<ApiResponse<MenuButtonListResponse[]>> {
    const buttons = await this.menuRepo.find({
      where: {
        parentId: data.parentId,
        type: MenuTypeEnum.BUTTON,
      },
      order: { sort: 'ASC' },
    });
    return ResponseUtil.success(buttons.map(toMenuButtonItem));
  }

  private async generateUniqueCode(menuType: MenuTypeEnum): Promise<string> {
    const prefix = menuType === MenuTypeEnum.MENU ? 'menu' : 'btn';
    const existingMenus = await this.menuRepo.find({
      select: { code: true },
      where: {
        type: menuType,
        code: Like(`${prefix}%`),
      },
    });

    let maxNum = 0;
    const pattern = new RegExp(`^${prefix}(\\d{4})`);
    for (const item of existingMenus) {
      const match = pattern.exec(item.code);
      if (match) {
        const num = Number.parseInt(match[1], 10);
        if (num > maxNum) {
          maxNum = num;
        }
      }
    }

    const newNum = maxNum + 1;
    return `${prefix}${String(newNum).padStart(4, '0')}`;
  }

  private buildMenuTree(menus: MenuEntity[]): MenuTreeResponse[] {
    interface TreeEntry {
      menu: MenuEntity;
      children: TreeEntry[];
    }

    const entryMap = new Map<number, TreeEntry>();
    for (const menu of menus) {
      entryMap.set(menu.id, { menu, children: [] });
    }

    const roots: TreeEntry[] = [];
    for (const menu of menus) {
      const entry = entryMap.get(menu.id)!;
      if (menu.parentId === 0) {
        roots.push(entry);
      } else {
        const parent = entryMap.get(menu.parentId);
        if (parent) {
          parent.children.push(entry);
        }
      }
    }

    roots.sort((a, b) => a.menu.sort - b.menu.sort);

    const convert = (entry: TreeEntry): MenuTreeResponse => {
      const children =
        entry.children.length > 0
          ? entry.children.map((child) => convert(child))
          : null;

      return {
        id: entry.menu.id,
        name: entry.menu.name,
        sort: entry.menu.sort,
        status: entry.menu.status,
        type: entry.menu.type,
        parentId: entry.menu.parentId,
        code: entry.menu.code,
        permissionId: entry.menu.permissionId ?? null,
        createdAt: entry.menu.createdAt,
        updatedAt: entry.menu.updatedAt,
        children,
      };
    };

    return roots.map((root) => convert(root));
  }
}
