'use client';

import { Suspense, useEffect } from 'react';
import { hydratePreferences } from '@/lib/preferences';
import { hydrateSiteSetting } from '@/lib/site-setting';
import { LoginForm, LoginFormFallback } from './LoginForm';

/**
 * 登录页（纯客户端外壳）
 *
 * - 静态导出下不能从服务端读品牌/站点设置，改为在客户端水合
 *   `hydrateSiteSetting()`（登录页标题、验证码开关）与
 *   `hydratePreferences()`（Logo、面板标题）；
 * - `LoginForm` 用了 `useSearchParams()`，必须包在 Suspense 里才能静态导出。
 */
export default function LoginPage() {
  useEffect(() => {
    void hydrateSiteSetting();
    void hydratePreferences();
  }, []);

  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  );
}
