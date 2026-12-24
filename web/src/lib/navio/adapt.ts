/**
 * Navio DTO ↔ 前端模型 的适配层
 *
 * 职责单一：只做形状翻译，不做网络请求，不做状态管理。
 *
 * 为什么要这一层：NavDeck 的前端组件（CardItem / CategorySection / WidgetBar …）
 * 全部按 NavDeck 自己的模型写死了字段名（`name` / `order` / `internalUrl`…），
 * 而 Navio 后端吐的是 `title` / `sort` / `lanUrl`…。直接把后端字段名改成
 * NavDeck 的名字意味着要改 Go 的 json tag，会破坏 Navio 现有生态（OpenAPI、
 * 导入导出、老数据）。所以在前端加一层翻译是最小侵入的做法。
 *
 * 图标是最麻烦的一块：Navio 的图标是结构体（文字/图片/在线图标三态），
 * 而 NavDeck 只认一个 URL 字符串。这里保留结构体到 `Card.navioIcon`，
 * 由 `NavioIconImage` 负责渲染，避免把三种形态压成一个 URL 造成信息丢失。
 */

import type { Card, Category, NavioIconInfo } from '@/types';
import {
  CARD_TYPE_DOCKER,
  CARD_TYPE_NORMAL,
  ICON_TYPE_IMAGE_URL,
  ICON_TYPE_ICON_ONLINE,
  ICON_TYPE_TEXT,
  type ItemGroup,
  type ItemGroupEditBody,
  type ItemIcon,
  type ItemIconEditBody,
  type ItemIconIconInfo,
  OPEN_METHOD_IFRAME,
  OPEN_METHOD_NEW_TAB,
} from './types';

/** Navio 用 0 表示「未分组」 */
const NO_GROUP = 0;

/**
 * 把 Navio 图标结构体归一化成结构体
 *
 * 后端历史原因可能返回残缺对象（缺 itemType 或 text），这里补齐成
 * 可安全渲染的形态，避免下游到处写防御性判断。
 */
function normalizeIcon(
  icon: ItemIconIconInfo | undefined | null,
  fallbackTitle: string,
): NavioIconInfo {
  if (!icon) {
    // 没有图标时退化成「取标题首字」的文字图标，与 Navio 缺省表现一致
    return {
      itemType: ICON_TYPE_TEXT,
      src: '',
      text: fallbackTitle.slice(0, 1).toUpperCase() || '?',
      backgroundColor: '',
    };
  }
  const itemType =
    typeof icon.itemType === 'number' && icon.itemType > 0
      ? icon.itemType
      : ICON_TYPE_TEXT;
  return {
    itemType,
    src: icon.src ?? '',
    text: icon.text ?? fallbackTitle.slice(0, 1).toUpperCase(),
    backgroundColor: icon.backgroundColor ?? '',
  };
}

/**
 * 图标结构体 → 可给 `<img src>` 用的地址
 *
 * 只有「图片 URL」这一态能直接当 img 用；在线图标（iconify 名）和文字态
 * 返回空串，由 `NavioIconImage` 分支渲染。这样 `Card.icon` 保持
 * NavDeck 的「要么是 URL、要么是空」的契约，`IconImage` 的兜底逻辑仍然有效。
 */
function iconToUrl(icon: NavioIconInfo): string {
  return icon.itemType === ICON_TYPE_IMAGE_URL ? icon.src : '';
}

/** 单个卡片 DTO → 前端 Card */
export function itemIconToCard(item: ItemIcon): Card {
  const navioIcon = normalizeIcon(item.icon, item.title ?? '');
  return {
    id: String(item.id),
    name: item.title ?? '',
    internalUrl: item.lanUrl ?? '',
    externalUrl: item.url ?? '',
    icon: iconToUrl(navioIcon),
    description: item.description ? item.description : null,
    categoryId:
      item.itemIconGroupId && item.itemIconGroupId !== NO_GROUP
        ? String(item.itemIconGroupId)
        : null,
    // Navio 的「弹框」是 openMethod=3；其余都按普通跳转处理
    openInDialog: item.openMethod === OPEN_METHOD_IFRAME,
    order: item.sort ?? 0,
    // Navio 不暴露创建/更新时间，用空串占位（前端只做展示兜底，不参与逻辑）
    createdAt: '',
    updatedAt: '',
    lucky: null,
    navioIcon,
    navioBackgroundColor: item.backgroundColor ?? '',
    navioCardType: item.cardType ?? CARD_TYPE_NORMAL,
    navioOpenMethod: item.openMethod ?? OPEN_METHOD_NEW_TAB,
    navioOnlyName: item.onlyName ?? '',
  };
}

/** 卡片列表 DTO → 前端 Card 列表（保持后端给的顺序，排序由调用方决定） */
export function itemIconsToCards(items: ItemIcon[] | null | undefined): Card[] {
  if (!Array.isArray(items)) return [];
  return items.map(itemIconToCard);
}

/** 单个分组 DTO → 前端 Category */
export function itemGroupToCategory(group: ItemGroup): Category {
  const style = group.cardStyle;
  return {
    id: String(group.id),
    name: group.title ?? '',
    icon: group.icon ? group.icon : null,
    // Navio 的分组没有独立配色，只有 cardStyle.textColor（卡片文字色）。
    // 直接当分类色会让分类徽章变成文字色，故留空，由前端用主题色兜底。
    color: null,
    order: group.sort ?? 0,
    navioDescription: group.description ?? '',
    navioOnlyName: group.onlyName ?? '',
    navioCardStyle: style
      ? {
          style: style.style ?? 0,
          textColor: style.textColor ?? '',
          textInfoHideDescription: style.textInfoHideDescription ?? false,
          textIconHideTitle: style.textIconHideTitle ?? false,
        }
      : undefined,
    navioPublicVisitHide: group.publicVisitHide ?? false,
  };
}

/** 分组列表 DTO → 前端 Category 列表 */
export function itemGroupsToCategories(
  groups: ItemGroup[] | null | undefined,
): Category[] {
  if (!Array.isArray(groups)) return [];
  return groups.map(itemGroupToCategory);
}

/**
 * 把卡片列表按分组聚合
 *
 * 后端有 `getListByGroupId`（按单个分组取）和 `getListAllGroup`（取全部）两个接口。
 * 为了减少请求数，首页用后者一次性拿全量，再在前端聚合。
 *
 * 未分组的卡片（categoryId=null）单独返回，对应 NavDeck 的「未分类」分区。
 */
export function groupCardsByCategory(
  categories: Category[],
  cards: Card[],
): { categories: Category[]; unclassified: Card[] } {
  const buckets = new Map<string, Card[]>();
  for (const category of categories) buckets.set(category.id, []);

  const unclassified: Card[] = [];
  for (const card of cards) {
    if (card.categoryId === null) {
      unclassified.push(card);
      continue;
    }
    const bucket = buckets.get(card.categoryId);
    if (bucket) bucket.push(card);
    else unclassified.push(card); // 分组已删但卡片还挂着旧 id：归到未分类，避免卡片消失
  }

  const sortByOrder = (a: Card, b: Card) => a.order - b.order;
  return {
    categories: categories
      .map((category) => ({
        ...category,
        cards: (buckets.get(category.id) ?? []).sort(sortByOrder),
      }))
      .sort((a, b) => a.order - b.order),
    unclassified: unclassified.sort(sortByOrder),
  };
}

// ── 反向：前端模型 → 后端写入体 ──────────────────────────────

/** 图标结构体归一化（写入前用，保证三种形态必填字段齐全） */
function iconForWrite(icon: NavioIconInfo | undefined): ItemIconIconInfo {
  const normalized = normalizeIcon(
    icon
      ? {
          itemType: icon.itemType,
          src: icon.src,
          text: icon.text,
          backgroundColor: icon.backgroundColor,
        }
      : null,
    icon?.text ?? '',
  );
  return normalized;
}

/**
 * 前端卡片 → Navio 写入体
 *
 * `id` 缺省即新建（后端 `edit` 接口按 id 是否为空区分增改）。
 * 分组 id 是数字，前端字符串要转回去；空 → 0（未分组）。
 */
export function cardToItemIconBody(
  card: Partial<Card> & { name: string },
  groupId: string | null,
): ItemIconEditBody {
  return {
    ...(card.id ? { id: Number(card.id) } : {}),
    cardType: card.navioCardType ?? CARD_TYPE_NORMAL,
    title: card.name,
    onlyName: card.navioOnlyName ?? '',
    url: card.externalUrl ?? '',
    lanUrl: card.internalUrl ?? '',
    description: card.description ?? '',
    openMethod: card.openInDialog
      ? OPEN_METHOD_IFRAME
      : (card.navioOpenMethod ?? OPEN_METHOD_NEW_TAB),
    sort: card.order ?? 0,
    backgroundColor: card.navioBackgroundColor ?? '',
    itemIconGroupId: groupId ? Number(groupId) : NO_GROUP,
    icon: iconForWrite(card.navioIcon),
    expandParam: null,
  };
}

/** 前端分类 → Navio 写入体 */
export function categoryToItemGroupBody(
  category: Partial<Category> & { name: string },
): ItemGroupEditBody {
  return {
    ...(category.id ? { id: Number(category.id) } : {}),
    icon: category.icon ?? '',
    title: category.name,
    onlyName: category.navioOnlyName ?? '',
    description: category.navioDescription ?? '',
    sort: category.order ?? 0,
    publicVisitHide: category.navioPublicVisitHide ?? false,
    cardStyle: category.navioCardStyle,
  };
}

/** 卡片是否是 Docker 卡片（渲染时走容器状态分支） */
export function isDockerCard(card: Card): boolean {
  return card.navioCardType === CARD_TYPE_DOCKER;
}

/** 是否是「图片 URL」型图标（决定用 img 还是文字/在线图标渲染） */
export function isImageIcon(icon: NavioIconInfo | undefined): boolean {
  return icon?.itemType === ICON_TYPE_IMAGE_URL && !!icon.src;
}

/** 是否是「在线图标」型（iconify 名） */
export function isOnlineIcon(icon: NavioIconInfo | undefined): boolean {
  return icon?.itemType === ICON_TYPE_ICON_ONLINE && !!icon.src;
}

/** 是否是「文字」型 */
export function isTextIcon(icon: NavioIconInfo | undefined): boolean {
  return !icon || icon.itemType === ICON_TYPE_TEXT;
}
