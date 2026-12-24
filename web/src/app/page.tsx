'use client';

import { AppShell } from '@astryxdesign/core/AppShell';
import { VStack } from '@astryxdesign/core/VStack';
import { useCallback, useEffect, useMemo } from 'react';
import useSWR from 'swr';
import type { AppearancePanelData } from '@/components/layout/AppearanceQuickPanel';
import { BackgroundLayer } from '@/components/layout/BackgroundLayer';
import { EditModeBanner } from '@/components/layout/EditModeBanner';
import { FloatingLogo } from '@/components/layout/FloatingLogo';
import { FloatingToolbar } from '@/components/layout/FloatingToolbar';
import { HomeClock } from '@/components/layout/HomeClock';
import { HomeContent } from '@/components/layout/HomeContent';
import { WidgetBar } from '@/components/layout/WidgetBar';
import { SearchBox } from '@/components/search/SearchBox';
import { groupCardsByCategory } from '@/lib/navio/adapt';
import { normalizeFontSize } from '@/lib/font-size';
import { usePreferences } from '@/lib/preferences';
import { listSearchEngines } from '@/lib/search-engines';
import { categoriesApi } from '@/services';
import type { Category, WidgetKey } from '@/types';

/** 首页数据 SWR key */
const HOME_KEY = 'navio/home/cards-and-groups';

/**
 * 首页
 *
 * 与 NavDeck 版本的差异：数据从「服务端 RSC 取库」改成「客户端 SWR 取
 * `getListAllGroup`」，一次请求同时拿到分组与卡片。
 *
 * 布局保持 NavDeck 原样：
 * - 左上 FloatingLogo、右上 FloatingToolbar（均为 fixed）
 * - 主体 max-w-1360px 居中：时钟/搜索、widget 横条、图标分区
 */
export default function HomePage() {
  const prefs = usePreferences();

  const { data, isLoading, mutate } = useSWR(HOME_KEY, categoriesApi.list);

  // 卡片增删改后由子组件广播刷新（静态导出下没有 router.refresh 的 RSC 往返）
  const handleRefresh = useCallback(() => {
    void mutate();
  }, [mutate]);

  useEffect(() => {
    const handler = () => handleRefresh();
    window.addEventListener('navio:data-refresh', handler);
    return () => window.removeEventListener('navio:data-refresh', handler);
  }, [handleRefresh]);

  const grouped = useMemo(() => {
    const categories = data ?? [];
    const flat = categories.flatMap((c) => c.cards ?? []);
    return groupCardsByCategory(categories as Category[], flat);
  }, [data]);

  // Navio 没有壁纸库实体，偏好里直接存路径，这里包装成 BackgroundLayer 需要的形状
  const wallpapers = useMemo(
    () =>
      prefs.wallpaper
        ? [
            {
              id: prefs.wallpaper,
              name: '当前壁纸',
              source: 'upload' as const,
              path: prefs.wallpaper,
              thumbnail: null,
              createdAt: '',
            },
          ]
        : [],
    [prefs.wallpaper],
  );

  const appearance: AppearancePanelData = {
    wallpapers,
    wallpaperPreferences: { wallpaper: prefs.wallpaper },
    wallpaperScrim: prefs.wallpaperScrim,
    fontSize: normalizeFontSize(prefs.fontSize),
    cardStatusBadge: prefs.cardStatusBadge,
  };

  const engines = useMemo(() => listSearchEngines(), []);

  // widget 实例的初始值直接取偏好（WidgetBar 内部再用 SWR 对齐）
  const initialInstances = useMemo(
    () =>
      prefs.widgetInstances.map((i) => ({
        id: i.id,
        widgetKey: i.widgetKey as WidgetKey,
        order: i.order,
        size: i.size,
        x: i.x,
        y: i.y,
      })),
    [prefs.widgetInstances],
  );

  return (
    <>
      <BackgroundLayer
        wallpapers={wallpapers}
        preferences={{ wallpaper: prefs.wallpaper }}
        scrim={prefs.wallpaperScrim}
      />
      <AppShell
        contentPadding={4}
        height="auto"
        // 背景透明：让 BackgroundLayer 的壁纸透出来
        style={{ backgroundColor: 'transparent' }}
      >
        <FloatingLogo brand={prefs.brand} />
        <FloatingToolbar
          networkMode={prefs.networkMode}
          cardSimpleMode={prefs.cardSimpleMode}
          appearance={appearance}
        />
        <EditModeBanner />

        <VStack gap={10} className="mx-auto w-full max-w-[1360px] pt-28">
          <VStack gap={4} className="mx-auto w-full max-w-[720px]">
            <HomeClock />
            <SearchBox initialEngine={prefs.searchEngine} engines={engines} />
          </VStack>

          <WidgetBar initialInstances={initialInstances} />

          {isLoading && !data ? (
            <p className="text-secondary py-16 text-center text-sm">加载中…</p>
          ) : (
            <HomeContent
              categories={grouped.categories}
              unclassifiedCards={grouped.unclassified}
              networkMode={prefs.networkMode}
              cardSimpleMode={prefs.cardSimpleMode}
              cardStatusBadge={prefs.cardStatusBadge}
            />
          )}
        </VStack>
      </AppShell>
    </>
  );
}
