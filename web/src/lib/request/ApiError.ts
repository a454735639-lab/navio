/**
 * 统一错误类型（兼容 NavDeck 的调用习惯）
 *
 * NavDeck 原本有一整套 `lib/request/ApiError` + `errorMiddleware`，
 * 改造后网络层换成了 `lib/navio/client`，错误类型是 `NavioError`。
 * 这里直接把 `NavioError` 作为 `ApiError` 导出，让原组件里的
 * `err instanceof ApiError && err.isNetworkError` 这类判断继续成立
 * （`isNetworkError` / `isAuthError` 都在 `NavioError` 上实现了）。
 */

import { NavioError } from '@/lib/navio/client';

export { NavioError as ApiError };

/** 是否是需要静默处理的「已取消」错误（组件卸载 / 页面离开） */
export function isAbortError(err: unknown): boolean {
  return (
    err instanceof NavioError &&
    (err.message === '请求已取消' || err.message === '页面已离开')
  );
}

/** 是否登录态失效（调用方通常不处理，由 client 层跳登录页） */
export function isAuthError(err: unknown): boolean {
  return err instanceof NavioError && err.isAuthError;
}
