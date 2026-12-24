/**
 * 分类（分组）service
 *
 * Navio 的「分组」= NavDeck 的「分类」。字段映射在 `lib/navio/adapt`。
 */

import {
  categoryToItemGroupBody,
  itemGroupToCategory,
  itemIconsToCards,
} from '@/lib/navio/adapt';
import { groupsApi as navioGroups } from '@/lib/navio/endpoints';
import type { Category } from '@/types';
import { fetchGroupedRaw } from './cards';

export const categoriesApi = {
  /**
   * 分类列表（含分类内卡片）
   *
   * 复用 `getListAllGroup`，一次请求同时拿到分类和卡片，避免 N+1。
   */
  list: async (): Promise<Category[]> => {
    const groups = await fetchGroupedRaw();
    return groups
      .map((group) => {
        const category = itemGroupToCategory(group);
        return { ...category, cards: itemIconsToCards(group.itemInfos ?? []) };
      })
      .sort((a, b) => a.order - b.order);
  },

  /** 新建分类 */
  create: async (body: {
    name: string;
    icon?: string | null;
    color?: string | null;
  }) => {
    const raw = await navioGroups.edit(
      categoryToItemGroupBody({
        name: body.name,
        icon: body.icon ?? '',
        // Navio 分组没有独立配色，只保留 cardStyle.textColor，故忽略 color
      }),
    );
    return itemGroupToCategory(raw);
  },

  /** 更新分类 */
  update: async (
    id: string,
    body: { name?: string; icon?: string | null; color?: string | null },
  ) => {
    const raw = await navioGroups.edit({
      id: Number(id),
      title: body.name ?? '',
      icon: body.icon ?? '',
    });
    return itemGroupToCategory(raw);
  },

  /**
   * 删除分类
   *
   * ⚠️ Navio 会**级联删除该分组下的所有卡片**（`itemIconGroup/deletes`）。
   * 调用方必须在确认框里讲清楚这一点。
   */
  delete: (id: string) => navioGroups.deletes([Number(id)]),

  /** 分类重排 */
  reorder: async (items: { id: string; order: number }[]) => {
    await navioGroups.saveSort(
      items.map((item) => ({ id: Number(item.id), sort: item.order })),
    );
  },
};
