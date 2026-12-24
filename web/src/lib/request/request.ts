/**
 * SWR 默认 fetcher
 *
 * NavDeck 原来有完整的 `lib/request/*`。改造后网络层是 `lib/navio/client`，
 * 这里只保留 SWR 需要的默认 fetcher。
 *
 * Navio 的绝大多数接口是 POST + 参数，所以组件里都显式传 fetcher
 * （如 `useSWR(cardsApi.statusKey, cardsApi.listStatuses)`）。
 * 这个全局 fetcher 只作兜底：传进来的是路径就以 GET 请求。
 */

import { NavioError, navioRequest } from '@/lib/navio/client';

/** SWR 默认 fetcher（兜底用） */
export function swrFetcher<T>(
  key: string,
  opts: { signal?: AbortSignal } = {},
): Promise<T> {
  return navioRequest<T>(key, { method: 'GET', signal: opts.signal });
}

/** 判断是否可忽略的错误（取消 / 登录态跳转中） */
export function shouldIgnoreError(err: unknown): boolean {
  if (!(err instanceof NavioError)) return false;
  return (
    err.isAuthError ||
    err.message === '请求已取消' ||
    err.message === '页面已离开'
  );
}
