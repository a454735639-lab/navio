/**
 * 卡片 service
 *
 * 从 NavDeck 的 `/api/cards` 语义映射到 Navio 的 `panel/itemIcon/*`。
 *
 * 两个实现要点：
 *
 * 1. **状态灯改为客户端探测**。NavDeck 原来在服务端用 Node 逐卡请求 HTTP，
 *    Navio 没有对应接口。这里用浏览器 `no-cors` GET 探测——与
 *    `lib/navio/network-probe` 同一原理：拿到任何响应（含 404/403）即在线，
 *    网络错误/超时即离线。受同源策略限制只能判断通断，对状态灯够用。
 *
 * 2. **排序必须带分组 id**。Navio 的 `itemIcon/saveSort` 把 `itemIconGroupId`
 *    放进 SQL 的 WHERE，传错或漏传会「0 行更新但仍返回成功」。所以这里按
 *    目标分组分组批量提交。
 */

import { cardToItemIconBody, itemIconToCard } from '@/lib/navio/adapt';
import {
  cardsApi as navioCards,
  type GroupWithItems,
} from '@/lib/navio/endpoints';
import { splitUrls } from '@/lib/navio/network-probe';
import type { CardFormValues } from '@/lib/validation';
import type { Card, CardStatus, CardStatusResult } from '@/types';

/** 拉取「分组 + 卡片」原始数据（分类与卡片 service 共用，避免重复请求） */
export async function fetchGroupedRaw(): Promise<GroupWithItems[]> {
  const payload = await navioCards.listAllGroup();
  return payload?.list ?? [];
}

/** 表单值 → Navio 写入体 */
function toWriteBody(values: Partial<CardFormValues>) {
  return cardToItemIconBody(
    {
      name: values.name ?? '',
      internalUrl: values.internalUrl ?? '',
      externalUrl: values.externalUrl ?? '',
      description: values.description || null,
      openInDialog: values.openInDialog ?? false,
      // 表单只给一个 icon 字符串，按「图片 URL」处理（与 NavDeck 语义一致）
      navioIcon: values.icon
        ? { itemType: 2, src: values.icon, text: '', backgroundColor: '' }
        : undefined,
    },
    values.categoryId ? String(values.categoryId) : null,
  );
}

/**
 * 单卡可达性探测
 *
 * 依次尝试内网、外网候选地址，第一个通的就返回 online。
 */
async function probeCard(card: Card, timeoutMs = 2500): Promise<CardStatus> {
  const candidates = [
    ...splitUrls(card.internalUrl),
    ...splitUrls(card.externalUrl),
  ];
  if (candidates.length === 0) return 'unknown';

  for (const candidate of candidates) {
    // https 页面探测 http 地址会被混合内容策略拦截，跳过而不是干等超时
    if (
      window.location.protocol === 'https:' &&
      candidate.startsWith('http://')
    ) {
      continue;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await fetch(candidate, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      return 'online';
    } catch {
      // 该候选不通，继续下一个
    } finally {
      clearTimeout(timer);
    }
  }
  return 'offline';
}

/** 批量探测（限制并发数，避免打满浏览器连接池） */
async function probeCards(cards: Card[]): Promise<CardStatusResult[]> {
  return Promise.all(
    cards.slice(0, 24).map(async (card) => ({
      id: card.id,
      status: await probeCard(card).catch((): CardStatus => 'unknown'),
    })),
  );
}

/** 从分组响应里取出全部卡片 */
function flattenCards(groups: GroupWithItems[]): Card[] {
  return groups.flatMap((group) => (group.itemInfos ?? []).map(itemIconToCard));
}

export const cardsApi = {
  /** 新建卡片 */
  create: async (body: CardFormValues) => {
    const raw = await navioCards.edit(toWriteBody(body));
    return raw ? itemIconToCard(raw) : null;
  },

  /** 更新卡片 */
  update: async (id: string, body: Partial<CardFormValues>) => {
    const raw = await navioCards.edit({ id: Number(id), ...toWriteBody(body) });
    return raw ? itemIconToCard(raw) : null;
  },

  /** 删除卡片 */
  delete: (id: string) => navioCards.deletes([Number(id)]),

  /** 批量删除 */
  batchDelete: (ids: string[]) => navioCards.deletes(ids.map(Number)),

  /** SWR key：卡片状态批量探测 */
  statusKey: 'navio/cards/status' as const,

  /**
   * 批量状态探测
   *
   * 需要知道有哪些卡片，所以顺手拉一次列表。SWR 60 秒轮询一次，
   * 等于每分钟多一次 `getListAllGroup`，开销可接受。
   */
  listStatuses: async (
    _key?: string,
    opts: { signal?: AbortSignal } = {},
  ): Promise<{ items: CardStatusResult[] }> => {
    if (opts.signal?.aborted) return { items: [] };
    const groups = await fetchGroupedRaw();
    return { items: await probeCards(flattenCards(groups)) };
  },

  /** 单卡片状态探测 */
  getStatus: async (id: string): Promise<CardStatusResult> => {
    const groups = await fetchGroupedRaw();
    const raw = groups
      .flatMap((g) => g.itemInfos ?? [])
      .find((item) => String(item.id) === id);
    if (!raw) return { id, status: 'unknown' };
    return { id, status: await probeCard(itemIconToCard(raw)) };
  },

  /** 卡片重排（按目标分组分组提交） */
  reorder: async (
    items: { id: string; order: number; categoryId: string | null }[],
  ) => {
    const byGroup = new Map<number, { id: number; sort: number }[]>();
    for (const item of items) {
      const groupId = item.categoryId ? Number(item.categoryId) : 0;
      const bucket = byGroup.get(groupId) ?? [];
      bucket.push({ id: Number(item.id), sort: item.order });
      byGroup.set(groupId, bucket);
    }
    await Promise.all(
      [...byGroup.entries()].map(([groupId, sortItems]) =>
        navioCards.saveSort(sortItems, groupId),
      ),
    );
  },

  /** 抓取站点 favicon（服务端抓，规避跨域与防盗链） */
  fetchFavicon: (url: string) => navioCards.getSiteFavicon(url),

  /**
   * iframe 嵌入预检（兼容 NavDeck 的 CardPreviewDialog）
   *
   * Navio 没有对应的服务端探测接口；浏览器受同源策略限制也读不到
   * 目标站点的 X-Frame-Options / CSP frame-ancestors 响应头。
   * 因此诚实返回 `unknown`，由弹框给出「可能无法嵌入」提示与外链按钮，
   * 而不是假装检测通过。
   */
  checkEmbedding: async (
    _url: string,
    opts: { signal?: AbortSignal } = {},
  ): Promise<{ status: 'allowed' | 'blocked' | 'unknown' }> => {
    if (opts.signal?.aborted) return { status: 'unknown' };
    return { status: 'unknown' };
  },
};
