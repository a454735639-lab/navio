'use client';

import { Spinner } from '@astryxdesign/core/Spinner';
import { Text } from '@astryxdesign/core/Text';

/**
 * 全局加载态
 *
 * 在客户端数据加载期间显示，替代空白屏；视觉与 NavDeck 保持一致。
 */
export default function Loading() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <Spinner size="lg" />
      <Text className="text-secondary">加载中…</Text>
    </main>
  );
}
