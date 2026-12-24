/**
 * 图标推荐（兼容 IconPicker）
 *
 * NavDeck 原来基于图标库 + 服务名/域名做加权推荐。Navio 没有内置图标库
 * （`iconsApi.getLibrary()` 返回空），所以这里退化成按名称子串匹配，
 * 在空库时返回空数组，不报错。
 */

export interface RecommendableIcon {
  name: string;
  label: string;
  url?: string;
}

/** 按卡片名 / 域名关键词在图标库里挑出最多 limit 个候选 */
export function getIconRecommendations<T extends RecommendableIcon>(
  items: T[],
  cardName?: string,
  sourceUrl?: string,
  limit = 3,
): T[] {
  const keywords = [cardName, sourceUrl]
    .filter(Boolean)
    .flatMap((raw) =>
      String(raw)
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .split(/[^a-z0-9\u4e00-\u9fa5]+/)
        .filter((word) => word.length >= 2),
    );
  if (keywords.length === 0) return [];

  return items
    .map((item) => {
      const haystack = `${item.name} ${item.label}`.toLowerCase();
      const score = keywords.reduce(
        (acc, word) => acc + (haystack.includes(word) ? 1 : 0),
        0,
      );
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}
