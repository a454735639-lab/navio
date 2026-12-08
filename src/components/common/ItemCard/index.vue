<script setup lang="ts">
import { ref } from 'vue'
import { PanelPanelConfigStyleEnum } from '@/enums'

interface Prop {
  cardTypeStyle: PanelPanelConfigStyleEnum
  class?: string
  backgroundColor?: string
  iconTextIconHideTitle?: boolean // 隐藏小图标标题
  iconTextColor?: string // 小图标文字颜色
  iconText?: string // 小图标文字
  sortStatus?: boolean // 拖拽排序状态下禁用 hover 位移
}

const props = withDefaults(defineProps<Prop>(), {})

const defaultBackground = '#2a2a2a6b'
const propClass = ref(props.class)
</script>

<template>
  <div class="item-card w-full">
    <!-- 详情图标 -->
    <div
      v-if="cardTypeStyle === PanelPanelConfigStyleEnum.info"
      class="item-card-info w-full rounded-xl transition-all duration-200 flex"
      :class="[propClass, { 'item-card-locked': sortStatus }]"
      :style="{
        'backgroundColor': backgroundColor ?? defaultBackground,
        '--custom-box-shadow-color': backgroundColor ?? defaultBackground,
      }"
    >
      <slot name="info" />
    </div>

    <!-- 极简图标（APP） -->
    <div
      v-if="cardTypeStyle === PanelPanelConfigStyleEnum.icon"
      class="item-card-small"
    >
      <div
        class="item-card-small-icon overflow-hidden rounded-xl w-[56px] h-[56px] mx-auto transition-all duration-200"
        :class="[propClass, { 'item-card-locked': sortStatus }]"
        :style="{
          'backgroundColor': backgroundColor ?? defaultBackground,
          '--custom-box-shadow-color': backgroundColor ?? defaultBackground,
        }"
      >
        <slot name="small" />
      </div>

      <div
        v-if="!iconTextIconHideTitle"
        class="item-card-small-title text-center app-icon-text-shadow cursor-pointer mt-[2px] text-[12px]"
        :style="{ color: iconTextColor }"
      >
        {{ iconText }}
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Pass details: 上浮 + 柔和扩散阴影，替代原来的多层 glow */
.item-card-info:hover,
.item-card-small-icon:hover {
  transform: translateY(-3px);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28),
    0 0 0 1px rgba(255, 255, 255, 0.14) inset;
}

/* 拖拽排序状态下禁用 hover 位移 */
.item-card-locked:hover {
  transform: none;
  box-shadow: none;
}
</style>
