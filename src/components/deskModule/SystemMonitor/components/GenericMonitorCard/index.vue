<script setup lang="ts">
// -------------------
// 系统监控图标临时使用（与 AppIcon/index.vue 一致）
// 如果确定这种方案将 AppIcon/index.vue 封装成通用组件
// -------------------

import { ref } from 'vue'
import { ItemCard } from '@/components/common'
import type { PanelPanelConfigStyleEnum } from '@/enums'

interface ExtendParam {
  path?: string
  title?: string
  color?: string
  warningThreshold?: number
  warningColor?: string
  [key: string]: unknown
}

interface Prop {
//   size?: number // 默认70
  extendParam?: ExtendParam
  iconTextColor?: string
  iconTextIconHideTitle?: boolean
  iconText?: string
  cardTypeStyle: PanelPanelConfigStyleEnum
  class?: string
  backgroundColor?: string
  glow?: string
}

const props = withDefaults(defineProps<Prop>(), {})
const propClass = ref(props.class)
</script>

<template>
  <div class="generic-monitor-card w-full" :style="{ '--nm-glow': glow || 'rgba(255,255,255,.35)' }">
    <ItemCard
      :card-type-style="cardTypeStyle"
      :icon-text="iconText"
      :icon-text-color="iconTextColor"
      :class="propClass"
      :background-color="backgroundColor"
      :icon-text-icon-hide-title="iconTextIconHideTitle"
    >
      <template #info>
        <!-- info 模式：环形仪表居中，不预留左侧图标空间（1Panel 环形瓦片以环形为视觉主体） -->
        <div class="w-full flex items-center justify-center">
          <slot name="info" />
        </div>
      </template>
      <template #small>
        <slot name="small" />
      </template>
    </ItemCard>
  </div>
</template>

<style scoped>
/* 玻璃态指标卡：半透明毛玻璃底 + 顶部高光 + 彩色光晕 + 悬停上浮
   灵感来自 B 端 StatsCard 玻璃看板；动效只动 transform，符合 150-250ms 铁律 */
.generic-monitor-card :deep(.item-card-info) {
  position: relative;
  overflow: hidden;
  backdrop-filter: blur(16px) saturate(165%);
  -webkit-backdrop-filter: blur(16px) saturate(165%);
  border: 1px solid rgba(255, 255, 255, 0.16);
  transition: transform 0.2s cubic-bezier(0.22, 0.61, 0.36, 1), box-shadow 0.2s, border-color 0.2s;
}
/* 顶部弧形高光 */
.generic-monitor-card :deep(.item-card-info)::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
  z-index: 2;
  pointer-events: none;
}
/* 右上彩色光晕，跟随每个监控项的图标色 */
.generic-monitor-card :deep(.item-card-info)::after {
  content: '';
  position: absolute;
  top: -45%;
  right: -25%;
  width: 140px;
  height: 140px;
  border-radius: 50%;
  background: var(--nm-glow);
  filter: blur(46px);
  opacity: 0.32;
  pointer-events: none;
  z-index: 0;
}
/* 悬停上浮 + 高光描边 */
.generic-monitor-card:hover :deep(.item-card-info) {
  transform: translateY(-4px);
  border-color: rgba(255, 255, 255, 0.3);
  box-shadow:
    0 20px 40px -16px rgba(0, 0, 0, 0.55),
    0 0 24px -6px var(--nm-glow);
}
@media (prefers-reduced-motion: reduce) {
  .generic-monitor-card :deep(.item-card-info) {
    transition: none;
  }
  .generic-monitor-card:hover :deep(.item-card-info) {
    transform: none;
  }
}
</style>
