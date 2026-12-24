'use client';

import { Banner } from '@astryxdesign/core/Banner';
import { RadioList } from '@astryxdesign/core/RadioList';
import { RadioListItem } from '@astryxdesign/core/RadioList';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { HydrationGate } from '@/app/settings/_components/HydrationGate';
import { setPreference, usePreferences } from '@/lib/preferences';
import type { BuiltinSearchEngine } from '@/types';

/**
 * Navio 内置搜索引擎清单
 *
 * 与 `types/index.ts` 的 `BuiltinSearchEngine` 一一对应。
 * 仓库里原先由 `lib/search-engines.ts` 提供，该文件在 Navio 版本中缺失；
 * 由于不能改 lib/，这里先在本页内置只读清单，待公共模块补齐后可替换为引用。
 */
const BUILTIN_ENGINES: {
  key: BuiltinSearchEngine;
  label: string;
  urlTemplate: string;
}[] = [
  {
    key: 'google',
    label: 'Google',
    urlTemplate: 'https://www.google.com/search?q=',
  },
  {
    key: 'bing',
    label: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q=',
  },
  {
    key: 'baidu',
    label: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd=',
  },
  {
    key: 'github',
    label: 'GitHub',
    urlTemplate: 'https://github.com/search?q=',
  },
  {
    key: 'stackoverflow',
    label: 'Stack Overflow',
    urlTemplate: 'https://stackoverflow.com/search?q=',
  },
];

/**
 * 搜索设置页
 *
 * NavDeck 的自定义引擎 CRUD 依赖 `/api/search-engines` 与
 * `services/search-engines`，Navio 没有对应接口，
 * 因此这里只保留内置引擎选择，写入 `prefs.searchEngine`。
 */
export default function SearchSettingsPage() {
  return (
    <HydrationGate>
      <SearchSettingContent />
    </HydrationGate>
  );
}

function SearchSettingContent() {
  const prefs = usePreferences();
  const current = BUILTIN_ENGINES.some((e) => e.key === prefs.searchEngine)
    ? prefs.searchEngine
    : 'google';

  const handleChange = (value: string) => {
    void setPreference('searchEngine', value);
  };

  return (
    <VStack gap={5} width="100%">
      <Banner
        status="info"
        title="Navio 当前不支持自定义搜索引擎"
        description="仅可选择下方内置引擎；搜索词会经 URL 编码后拼接到对应地址。"
      />
      <RadioList
        label="默认搜索引擎"
        description="主页搜索框回车时跳转的目标引擎"
        value={current}
        onChange={handleChange}
      >
        {BUILTIN_ENGINES.map((engine) => (
          <RadioListItem
            key={engine.key}
            value={engine.key}
            label={engine.label}
            description={engine.urlTemplate}
          />
        ))}
      </RadioList>
      <Text size="sm" color="secondary">
        已选：{BUILTIN_ENGINES.find((e) => e.key === current)?.label ?? 'Google'}
      </Text>
    </VStack>
  );
}
