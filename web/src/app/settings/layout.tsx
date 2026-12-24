'use client';

import { AppShell } from '@astryxdesign/core/AppShell';
import { FloatingLogo } from '@/components/layout/FloatingLogo';
import { FloatingToolbar } from '@/components/layout/FloatingToolbar';
import { SettingsHomeLink } from '@/components/settings/SettingsHomeLink';
import { SettingsLayout } from '@/components/settings/SettingsLayout';
import { SettingsSideNav } from '@/components/settings/SettingsSideNav';
import { usePreferences } from '@/lib/preferences';

/**
 * 设置面板布局（纯客户端外壳）
 *
 * Navio 静态导出下没有服务端取数：品牌、网络模式、卡片简洁模式全部来自
 * `usePreferences()` 的内存订阅；侧栏与移动端的分级入口由 `SettingsSideNav`
 * 按 `useIsAdmin()` 过滤。
 *
 * - 共用 FloatingLogo + FloatingToolbar（与主页一致）
 * - 桌面侧栏随 AppShell 保持吸顶，设置内容随文档滚动
 * - 大屏与首页一致：整体限制最大宽度并居中（1360px）
 */
export default function SettingsRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const prefs = usePreferences();
  const brand = prefs.brand;

  /**
   * AppShell 断点固定为 none，移动端由 SideNav 的 max-md:hidden 控制，
   * 避免 matchMedia hydration 前后首屏布局变化。
   */
  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[1360px]">
      <AppShell
        contentPadding={4}
        height="auto"
        sideNav={<SettingsSideNav />}
        mobileNav={{ breakpoint: 'none', hasToggle: false }}
      >
        <FloatingLogo brand={brand} />
        {/* Logo 与标题都隐藏时，品牌入口会一起消失；这里补一个同位置的回首页图标 */}
        {!brand.showLogo && !brand.showTitle && <SettingsHomeLink />}
        <FloatingToolbar
          networkMode={prefs.networkMode}
          cardSimpleMode={prefs.cardSimpleMode}
        />
        <SettingsLayout>{children}</SettingsLayout>
      </AppShell>
    </div>
  );
}
