/**
 * favicon 抓取结果类型
 *
 * 原本属于 NavDeck 的 `lib/favicon`（服务端 cheerio 解析）。
 * 改造后 favicon 抓取走 Navio 服务端接口，这里只保留组件间共享的结果类型。
 */

export interface FaviconResult {
  url: string;
  ok: boolean;
  error?: string;
  title?: string;
}
