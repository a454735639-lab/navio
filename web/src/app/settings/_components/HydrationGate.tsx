'use client';

import { Spinner } from '@astryxdesign/core/Spinner';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useEffect, useState } from 'react';
import { hydratePreferences } from '@/lib/preferences';

interface HydrationGateProps {
  /**
   * 需要等待的水合动作
   *
   * 默认是面板偏好（主题/字号/壁纸/卡片显示）。通用设置页还要等站点设置，
   * 那里传 `hydrateSiteSetting` 进来。
   */
  hydrate?: () => Promise<unknown>;
  children: React.ReactNode;
}

/**
 * 水合闸门
 *
 * 静态导出下 HTML 是构建期生成的，首帧拿不到任何服务端数据：
 * 偏好只能读 `DEFAULT_PREFS`，站点设置只能读 `DEFAULT_SITE_SETTING`。
 * 如果直接把这两份默认值当作表单初值传给 `ThemeForm` / `WallpaperManager`
 * 这类「用 useState(initialXxx) 记住初值」的组件，等真实配置回来后
 * 它们的内部 state 不会跟着更新，用户会看到一份错的值。
 *
 * 所以设置页统一先等一次水合，再渲染真正的表单。
 */
export function HydrationGate({
  hydrate = hydratePreferences,
  children,
}: HydrationGateProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // 失败也要放行：水合本身已降级为默认值，不能让设置页永远转圈
    void hydrate().finally(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrate]);

  if (!ready) {
    return (
      <VStack gap={3} align="center" width="100%">
        <Spinner size="lg" />
        <Text size="sm" color="secondary">
          正在读取配置…
        </Text>
      </VStack>
    );
  }

  return <>{children}</>;
}
