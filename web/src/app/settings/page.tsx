'use client';

import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useIsAdmin } from '@/lib/auth-store';
import { getSettingsNavItems } from '@/components/settings/settings-nav-items';

/**
 * 设置首页（入口卡片网格）
 *
 * 与侧栏共用 `getSettingsNavItems(isAdmin)`，管理类入口只对管理员展示。
 */
export default function SettingsIndexPage() {
  const isAdmin = useIsAdmin();
  const items = getSettingsNavItems(isAdmin);

  return (
    <VStack gap={4} width="100%">
      <VStack gap={1}>
        <Text as="h1" size="lg" weight="semibold">
          设置
        </Text>
        <Text size="sm" color="secondary">
          站点、外观与面板运行参数；带「管理员」标记的入口仅管理员可见。
        </Text>
      </VStack>

      <Grid columns={{ minWidth: 240 }} gap={3} width="100%">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <ClickableCard
              key={item.href}
              label={item.label}
              href={item.href}
              padding={4}
              elevation="low"
            >
              <HStack gap={3} align="start" width="100%">
                <Icon size={18} aria-hidden="true" />
                <VStack gap={1} align="start">
                  <HStack gap={2} align="center">
                    <Text size="sm" weight="medium">
                      {item.label}
                    </Text>
                    {item.isAdminOnly && (
                      <Text size="xsm" color="secondary">
                        管理员
                      </Text>
                    )}
                  </HStack>
                  <Text type="supporting" textWrap="pretty">
                    {item.description}
                  </Text>
                </VStack>
              </HStack>
            </ClickableCard>
          );
        })}
      </Grid>
    </VStack>
  );
}
