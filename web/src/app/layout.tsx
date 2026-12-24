import type { Metadata } from 'next';
import './globals.css';
import { AuthGate } from '@/components/layout/AuthGate';
import { THEME_SCRIPT_CODE } from '@/hooks/useTheme';
import { Providers } from './providers';

/**
 * 根布局
 *
 * 静态导出（`output: 'export'`）下不能有服务端取数，所以：
 *   - 元数据是构建期静态值；运行时由 `Providers` 用偏好/站点设置覆盖标题与 favicon
 *   - 主题在首帧前由 inline script 同步，避免亮暗闪烁
 *   - 路由保护交给客户端 `AuthGate`（没有 middleware 可用）
 *
 * 字体：不使用 `next/font/google`（构建期需要联网拉字体，NAS 环境不可靠）。
 * 品牌像素字体 KWGTDot47 是自托管的（见 globals.css 的 @font-face），
 * `--font-geist-sans` 只作为中文回退栈的占位，这里用系统字体栈兜底。
 */
export const metadata: Metadata = {
  title: 'Navio',
  description: '自托管个人导航面板',
  // 强制 360 系双核浏览器使用 webkit 极速内核，避免云规则切到 IE 兼容模式
  other: { renderer: 'webkit' },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className="h-full antialiased"
      style={{
        // 与 globals.css 里 var(--font-geist-sans) 的引用对齐，避免字体栈断链
        ['--font-geist-sans' as string]:
          'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif',
        ['--font-geist-mono' as string]:
          'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      }}
    >
      <head>
        {/* 主题初始化必须是普通同步脚本，next/script 会推入 __next_s 队列 */}
        <script
          id="theme-init"
          dangerouslySetInnerHTML={{ __html: THEME_SCRIPT_CODE }}
        />
        {/* 入场动画会话门控：首访播放一次，会话内二次访问直接呈现 */}
        <script
          id="entrance-gate"
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{if(sessionStorage.getItem('navio-launched')==='1'){document.documentElement.dataset.entered='1';}sessionStorage.setItem('navio-launched','1');}catch(e){}})();",
          }}
        />
      </head>
      <body
        className="min-h-full flex flex-col"
        suppressHydrationWarning
      >
        <Providers>
          <AuthGate>{children}</AuthGate>
        </Providers>
      </body>
    </html>
  );
}
