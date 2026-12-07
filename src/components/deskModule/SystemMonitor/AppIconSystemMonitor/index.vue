<script setup lang="ts">
import { computed } from 'vue'
import { MonitorType } from '../typings'
import type { CardStyle } from '../typings'
import GenericMonitorCard from '../components/GenericMonitorCard/index.vue'
import CardCPU from './CPU.vue'
import Memory from './Memory.vue'
import Disk from './Disk.vue'
import Network from './Network.vue'
import { SvgIcon } from '@/components/common'
import { PanelPanelConfigStyleEnum } from '@/enums'

interface ExtendParam {
  path?: string
  title?: string
  color?: string
  warningThreshold?: number
  warningColor?: string
  [key: string]: unknown
}

interface Prop {
  extendParam?: ExtendParam
  iconTextColor?: string
  iconTextIconHideTitle: boolean
  cardTypeStyle: PanelPanelConfigStyleEnum
  monitorType: string
  cardStyle: CardStyle
}

const props = withDefaults(defineProps<Prop>(), {})

const iconText = computed(() => {
  switch (props.monitorType) {
    case MonitorType.cpu:
      return 'CPU'
    case MonitorType.disk:
      return props.extendParam?.path || ''
    case MonitorType.memory:
      return 'RAM'
    case MonitorType.network:
      return 'NET'
  }
  return ''
})
const refreshInterval = 5000

// 玻璃态指标卡：半透明玻璃底 + 白字 + 彩色进度环（跟随图标色）+ 半透明轨道
const LIGHT_BG = 'rgba(255, 255, 255, 0.10)'
const LIGHT_TEXT = '#ffffff'
const LIGHT_PROGRESS = '#3b82f6' // fallback：extendParam.color 未设置时使用
const LIGHT_RAIL = 'rgba(255, 255, 255, 0.14)'

// 进度环 / 光晕跟随每个监控项的图标色，保持同色系视觉统一
const progressColor = computed(() => props.extendParam?.color || LIGHT_PROGRESS)
const glowColor = computed(() => props.extendParam?.color || 'rgba(255,255,255,.35)')

// 阈值配色（兼容旧配置未设置警告色的情况）
const warningThreshold = computed(() => props.extendParam?.warningThreshold ?? 0)
const warningColor = computed(() => props.extendParam?.warningColor || '#ef4444')

</script>

<template>
  <div class="w-full">
    <GenericMonitorCard
      :icon-text-icon-hide-title="false"
      :card-type-style="cardTypeStyle"
      :icon-text="extendParam?.title || iconText"
      :icon-text-color="iconTextColor"
      :background-color="LIGHT_BG"
      :glow="glowColor"
    >
      <template #icon>
        <!-- 图标 -->
        <div class="w-[60px] h-[70px]">
          <div class="app-icon w-[60px] h-full flex items-center justify-center text-white">
            <SvgIcon v-if="monitorType === MonitorType.cpu" icon="solar-cpu-bold" :style="{ color: extendParam?.color }" style="width:35px;height:35px" />
            <SvgIcon v-if="monitorType === MonitorType.memory" icon="material-symbols-memory-alt-rounded" :style="{ color: extendParam?.color }" style="width:35px;height:35px" />
            <SvgIcon v-if="monitorType === MonitorType.disk" icon="clarity-hard-disk-solid" :style="{ color: extendParam?.color }" style="width:35px;height:35px" />
            <SvgIcon v-if="monitorType === MonitorType.network" icon="solar-transfer-horizontal-bold" :style="{ color: extendParam?.color }" style="width:35px;height:35px" />
          </div>
        </div>
      </template>
      <template #info>
        <!-- 如果为纯白色，将自动根据背景的明暗计算字体的黑白色 -->
        <div
          class=" w-full text-white flex items-center"
        >
          <CardCPU
            v-if="monitorType === MonitorType.cpu"
            :card-type-style="PanelPanelConfigStyleEnum.info"
            :progress-color="progressColor"
            :progress-rail-color="LIGHT_RAIL"
            :text-color="LIGHT_TEXT"
            :refresh-interval="refreshInterval"
            :warning-threshold="warningThreshold"
            :warning-color="warningColor"
          />
          <Memory
            v-else-if="monitorType === MonitorType.memory"
            :card-type-style="PanelPanelConfigStyleEnum.info"
            :progress-color="progressColor"
            :progress-rail-color="LIGHT_RAIL"
            :text-color="LIGHT_TEXT"
            :refresh-interval="refreshInterval"
            :warning-threshold="warningThreshold"
            :warning-color="warningColor"
          />
          <Disk
            v-else-if="monitorType === MonitorType.disk"
            :card-type-style="PanelPanelConfigStyleEnum.info"
            :progress-color="progressColor"
            :progress-rail-color="LIGHT_RAIL"
            :text-color="LIGHT_TEXT"
            :path="extendParam?.path || ''"
            :title="extendParam?.title || ''"
            :refresh-interval="refreshInterval"
            :warning-threshold="warningThreshold"
            :warning-color="warningColor"
          />
          <Network
            v-else-if="monitorType === MonitorType.network"
            :card-type-style="PanelPanelConfigStyleEnum.info"
            :progress-color="progressColor"
            :progress-rail-color="LIGHT_RAIL"
            :text-color="LIGHT_TEXT"
            :refresh-interval="refreshInterval"
            :warning-threshold="warningThreshold"
            :warning-color="warningColor"
          />
        </div>
      </template>
      <template #small>
        <CardCPU
          v-if="monitorType === MonitorType.cpu"
          :card-type-style="PanelPanelConfigStyleEnum.icon"
          :progress-color="progressColor"
          :progress-rail-color="LIGHT_RAIL"
          :text-color="LIGHT_TEXT"
          :refresh-interval="refreshInterval"
          :warning-threshold="warningThreshold"
          :warning-color="warningColor"
        />
        <Memory
          v-else-if="monitorType === MonitorType.memory"
          :card-type-style="PanelPanelConfigStyleEnum.icon"
          :progress-color="progressColor"
          :progress-rail-color="LIGHT_RAIL"
          :text-color="LIGHT_TEXT"
          :refresh-interval="refreshInterval"
          :warning-threshold="warningThreshold"
          :warning-color="warningColor"
        />
        <Disk
          v-else-if="monitorType === MonitorType.disk"
          :card-type-style="PanelPanelConfigStyleEnum.icon"
          :progress-color="progressColor"
          :progress-rail-color="LIGHT_RAIL"
          :text-color="LIGHT_TEXT"
          :path="extendParam?.path || ''"
          :title="extendParam?.title || ''"
          :refresh-interval="refreshInterval"
          :warning-threshold="warningThreshold"
          :warning-color="warningColor"
        />
        <Network
          v-else-if="monitorType === MonitorType.network"
          :card-type-style="PanelPanelConfigStyleEnum.icon"
          :progress-color="progressColor"
          :progress-rail-color="LIGHT_RAIL"
          :text-color="LIGHT_TEXT"
          :refresh-interval="refreshInterval"
          :warning-threshold="warningThreshold"
          :warning-color="warningColor"
        />
      </template>
    </GenericMonitorCard>
  </div>
</template>
