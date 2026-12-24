/**
 * 内置搜索引擎清单
 *
 * Navio 没有自定义搜索引擎接口，所以只有这 5 个常驻引擎。
 *（从 NavDeck 移植，保持视觉与交互一致。）
 */

import type { SearchEngineConfig } from '@/types';

export const BUILTIN_SEARCH_ENGINES: readonly SearchEngineConfig[] = [
  {
    key: 'google',
    name: 'Google',
    urlTemplate: 'https://www.google.com/search?q=',
    logo: null,
  },
  {
    key: 'bing',
    name: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q=',
    logo: null,
  },
  {
    key: 'baidu',
    name: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd=',
    logo: null,
  },
  {
    key: 'github',
    name: 'GitHub',
    urlTemplate: 'https://github.com/search?q=',
    logo: null,
  },
  {
    key: 'stackoverflow',
    name: 'Stack Overflow',
    urlTemplate: 'https://stackoverflow.com/search?q=',
    logo: null,
  },
];

/** 返回内置引擎列表（Navio 无自定义引擎，等价于常驻清单） */
export function listSearchEngines(): SearchEngineConfig[] {
  return [...BUILTIN_SEARCH_ENGINES];
}

/** 按 key 取引擎配置，未知 key 回退到第一个 */
export function getSearchEngineConfig(key: string): SearchEngineConfig {
  return (
    BUILTIN_SEARCH_ENGINES.find((e) => e.key === key) ??
    BUILTIN_SEARCH_ENGINES[0]
  );
}
