'use client';

import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import { LinkProvider } from '@astryxdesign/core/Link';
import '@astryxdesign/core/reset.css';
import { ToastViewport } from '@astryxdesign/core/Toast';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { SWRConfig } from 'swr';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import { useTheme } from '@/hooks/useTheme';
import { astryxZh } from '@/lib/astryx-locale-zh';
import { installContextMenuAnchorFallback } from '@/lib/context-menu-anchor-fallback';
import { installContextMenuTouchGuard } from '@/lib/context-menu-touch-guard';
import {
  getPreferences,
  hydratePreferences,
  syncProbeConfig,
  usePreferences,
} from '@/lib/preferences';
import { errorMiddleware } from '@/lib/request/middleware';
import { applyDocumentTitle, applyFavicon, hydrateSiteSetting, useSiteSetting } from '@/lib/site-setting';
import { FONT_SIZE_DEFAULT } from '@/types';

/**
 * 全局 Providers
 *
 * 与 NavDeck 版本的差异：偏好不再走 SWR 拉数据库，而是
 * `lib/preferences` 的一次性水合 + 内存订阅（存 Navio 的 UserConfig.panel）。
 * 主题、字号、站点标题/favicon 都在这里统一同步到 DOM。
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const { resolved, setMode } = useTheme();
  const prefs = usePreferences();
  const site = useSiteSetting();

  // 启动水合：并行拉面板配置与站点设置
  useEffect(() => {
    void hydratePreferences();
    void hydrateSiteSetting();
  }, []);

  // 主题以服务端配置为权威来源，localStorage 只是水合前的缓存。
  // 只在首次拿到配置时对账一次，避免与用户切换打架。
  const themeReconciled = useRef(false);
  useEffect(() => {
    if (themeReconciled.current) return;
    if (!getPreferences().theme) return;
    themeReconciled.current = true;
    setMode(prefs.theme);
  }, [prefs.theme, setMode]);

  // 字号：直接改根字号，组件里全部用 rem 排版
  useEffect(() => {
    const size = prefs.fontSize || FONT_SIZE_DEFAULT;
    document.documentElement.style.fontSize = `${size}%`;
  }, [prefs.fontSize]);

  // 站点标题与 favicon（静态导出的 index.html 是构建期固定值，必须运行时覆盖）
  useEffect(() => {
    applyDocumentTitle(prefs.brand.title || site.title);
  }, [prefs.brand.title, site.title]);
  useEffect(() => {
    applyFavicon(site.favicoUrl);
  }, [site.favicoUrl]);

  // 把网络探针配置推给探测模块（模块本身不依赖 React）
  useEffect(() => {
    syncProbeConfig(prefs);
  }, [prefs]);

  // 老内核浏览器不支持 CSS anchor positioning，右键菜单位置会退化
  useEffect(() => {
    const uninstallTouchGuard = installContextMenuTouchGuard();
    const uninstallAnchorFallback = installContextMenuAnchorFallback();
    return () => {
      uninstallTouchGuard();
      uninstallAnchorFallback?.();
    };
  }, []);

  return (
    <Theme theme={neutralTheme} mode={resolved}>
      <InternationalizationProvider locale="zh" messages={{ zh: astryxZh }}>
        <LinkProvider component={Link}>
          <SWRConfig
            value={{
              revalidateOnFocus: true,
              revalidateOnReconnect: true,
              revalidateIfStale: true,
              errorRetryCount: 0,
              use: [errorMiddleware],
            }}
          >
            <ToastViewport position="topEnd">
              <ServiceWorkerRegister />
              {children}
            </ToastViewport>
          </SWRConfig>
        </LinkProvider>
      </InternationalizationProvider>
    </Theme>
  );
}
