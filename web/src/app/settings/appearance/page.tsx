'use client';

import { VStack } from '@astryxdesign/core/VStack';
import { HydrationGate } from '@/app/settings/_components/HydrationGate';
import { CardStatusBadgeSetting } from '@/components/settings/CardStatusBadgeSetting';
import { ThemeForm } from '@/components/settings/ThemeForm';
import { ViewDisplaySetting } from '@/components/settings/ViewDisplaySetting';
import { WallpaperManager } from '@/components/settings/WallpaperManager';
import { normalizeFontSize } from '@/lib/font-size';
import { usePreferences } from '@/lib/preferences';
import type { Wallpaper } from '@/types';

/**
 * 外观设置页
 *
 * - 主题模式 / 字号 / 可达状态点：usePreferences 内存订阅
 * - 壁纸列表与当前壁纸：同样来自 prefs.wallpapers（Navio 无独立壁纸库）
 * - 卡片简洁模式 / Widget 横条：复用 ViewDisplaySetting
 */
export default function AppearanceSettingsPage() {
  return (
    <HydrationGate>
      <AppearanceContent />
    </HydrationGate>
  );
}

function AppearanceContent() {
  const prefs = usePreferences();
  const wallpapers: Wallpaper[] = prefs.wallpapers.map((item) => ({
    id: item.id,
    name: item.name,
    source: item.source,
    path: item.path,
    thumbnail: null,
    createdAt: item.createdAt,
  }));

  return (
    <VStack gap={6} width="100%">
      <ThemeForm initialFontSize={normalizeFontSize(prefs.fontSize)}>
        <CardStatusBadgeSetting initialEnabled={prefs.cardStatusBadge} />
      </ThemeForm>
      <WallpaperManager
        wallpapers={wallpapers}
        preferences={{ wallpaper: prefs.wallpaper }}
        initialScrim={prefs.wallpaperScrim}
      />
      <ViewDisplaySetting initialCardSimpleMode={prefs.cardSimpleMode} />
    </VStack>
  );
}
