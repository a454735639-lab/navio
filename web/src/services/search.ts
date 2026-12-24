/**
 * 搜索 service
 *
 * Navio 没有搜索接口，但卡片数据本来就在浏览器里，
 * 所以直接用 `lib/search` 的拼音/首字母匹配（`pinyin-pro`）在客户端算。
 *
 * 这比 NavDeck 原来的服务端搜索更快（零网络往返），
 * 代价是要先拉一次卡片列表——首页本来就要拉，等于免费。
 */

import { searchCards } from '@/lib/search';
import type { Card } from '@/types';
import { fetchGroupedRaw } from './cards';
import { itemIconToCard } from '@/lib/navio/adapt';

export type { SearchHit, SearchMatch } from '@/lib/search';

export const searchApi = {
  /** 按关键词搜索卡片（子串 + 拼音 + 首字母缩写） */
  search: async (
    query: string,
    _opts: { signal?: AbortSignal } = {},
  ): Promise<{ items: ReturnType<typeof searchCards> }> => {
    const keyword = String(query ?? '').trim();
    if (!keyword) return { items: [] };

    const groups = await fetchGroupedRaw();
    const cards: Card[] = groups.flatMap((group) =>
      (group.itemInfos ?? []).map(itemIconToCard),
    );

    return { items: searchCards(cards, keyword) };
  },
};
