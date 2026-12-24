'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { Spinner } from '@astryxdesign/core/Spinner';
import { hydrateAuth, useAuth } from '@/lib/auth-store';
import { getToken } from '@/lib/navio/client';

/**
 * 鉴权闸门（替代 Next.js middleware）
 *
 * 静态导出下没有 middleware，路由保护只能在客户端做。
 *
 * 判定顺序：
 *   1. 没有 token → 立刻跳登录页（带 `?next=`，登录后回跳）
 *   2. 有 token → 调 `getInfo` 验证；失败时 `client.ts` 已清 token 并跳转
 *
 * 加载期间渲染全屏 spinner，避免先闪一下空白面板再跳走。
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { ready, authenticated } = useAuth();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    // 没有 token：不请求，直接判未登录
    if (!getToken()) {
      setChecked(true);
      return;
    }
    let cancelled = false;
    void hydrateAuth().finally(() => {
      if (!cancelled) setChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // 登录页不需要鉴权，直接放行；否则会永远停在 loading spinner 上，
    // 因为未登录时 authenticated 恒为 false。
    if (pathname.startsWith('/login')) return;
    if (!checked) return;
    if (authenticated) return;
    const next = encodeURIComponent(`${pathname}${window.location.search}`);
    window.location.replace(`/login/?next=${next}`);
  }, [authenticated, checked, pathname]);

  // 登录页直通
  if (pathname.startsWith('/login')) return <>{children}</>;

  if (!checked || !authenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  return <>{children}</>;
}
