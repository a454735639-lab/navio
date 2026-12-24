/**
 * 图标 / favicon service
 *
 * NavDeck 自己维护图标库 + cheerio 抓 favicon；Navio 有服务端抓取接口
 * （`itemIcon/getSiteFavicon`、`getSiteFaviconList`），直接复用。
 */

import { cardsApi as navioCards, filesApi } from '@/lib/navio/endpoints';

/** favicon 抓取结果（与 NavDeck 的 FaviconResult 语义对齐） */
export interface FaviconResult {
  url: string;
  /** 是否成功抓到 */
  ok: boolean;
  error?: string;
  /** 站点标题（NavDeck 的自动抓取会顺带回填卡片名，Navio 无此字段） */
  title?: string;
}

/** 内置图标库条目 */
export interface LibraryCatalogItem {
  name: string;
  label: string;
  url: string;
}

export const iconsApi = {
  /**
   * 抓取站点 favicon
   *
   * Navio 在服务端完成解析与下载，规避跨域与防盗链，所以这里只是透传。
   */
  getFavicon: async (url: string): Promise<FaviconResult> => {
    try {
      const result = await navioCards.getSiteFavicon(url);
      return { url: result?.iconUrl ?? '', ok: !!result?.iconUrl };
    } catch (err) {
      return {
        url: '',
        ok: false,
        error: err instanceof Error ? err.message : '抓取失败',
      };
    }
  },

  /** 候选 favicon 列表（同一站点的多种尺寸/格式） */
  listFavicons: async (url: string): Promise<string[]> => {
    const payload = await navioCards.getSiteFaviconList(url);
    return payload?.list ?? [];
  },

  /**
   * 上传图标文件
   *
   * `scope` 参数保留以兼容原调用点（'cards' / 'brand' / 'library'），
   * Navio 的图片上传只有一个接口，按图片类型落盘。
   */
  upload: async (file: File, _scope = 'cards'): Promise<{ path: string }> => {
    const record = await filesApi.uploadImg(file);
    return { path: record?.url ?? '' };
  },

  /** 删除已上传的图标（Navio 按文件 id 删；传路径时忽略，由文件管理页处理） */
  delete: async (_path: string): Promise<void> => {
    // Navio 的文件删除需要数字 id，路径无法反查，这里保持空实现：
    // 上传的图标会在「文件管理」里统一清理，不做即时回收。
  },

  /** 图片代理地址（绕过跨域/防盗链） */
  proxyUrl: (url: string) => navioCards.imageProxyUrl(url),

  /**
   * 内置图标库（兼容 IconPicker）
   *
   * Navio 没有随包发布的内置图标库，因此返回空数组；
   * 用户仍可通过「自动抓取 favicon」「图片 URL」「上传」三种方式设置图标。
   */
  getLibrary: async (): Promise<{ items: LibraryCatalogItem[] }> => ({
    items: [],
  }),
};
