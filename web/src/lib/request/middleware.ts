/**
 * SWR 错误中间件
 *
 * 职责收窄为「记录 + 过滤」：鉴权错误由 `lib/navio/client` 统一处理
 * （清 token + 跳登录页），这里不再重复弹提示，避免未登录首屏刷屏。
 */

import { type Middleware, SWRHook } from 'swr';
import { NavioError } from '@/lib/navio/client';

/** 全局错误回调（组件可覆盖） */
let onError: ((err: unknown) => void) | null = null;

/** 注册全局错误处理（例如接 Toast） */
export function setGlobalErrorHandler(handler: ((err: unknown) => void) | null) {
  onError = handler;
}

export const errorMiddleware: Middleware = (useSWRNext: SWRHook) => {
  return (key, fetcher, config) => {
    const extendedConfig = {
      ...config,
      onError: (err: unknown) => {
        // 鉴权失败/请求取消不算业务错误
        if (err instanceof NavioError && err.isAuthError) return;
        onError?.(err);
        const originalOnError = config?.onError as
          | ((e: unknown, k: unknown, c: unknown) => void)
          | undefined;
        originalOnError?.(err, key, config);
      },
    };
    return useSWRNext(key, fetcher, extendedConfig);
  };
};
