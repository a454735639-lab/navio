<script setup lang="ts">
import { computed } from 'vue'
// 卡片列表
import NormalCard from './NormalCard.vue'
import BuiltInApp from './BuiltInApp.vue'
import DockerCard from './DockerCard.vue'

import { PanelCardType, PanelPanelConfigStyleEnum } from '@/enums'

interface Prop {
  cardInfo: Panel.ItemInfo
  forceBackground?: string // 强制背景色
  iconTextColor?: string
  iconTextInfoHideDescription?: boolean
  iconTextIconHideTitle?: boolean
  cardType: PanelCardType
  cardStyle: PanelPanelConfigStyleEnum
  sortStatus: boolean
}

const props = defineProps<Prop>()
const emit = defineEmits<{
  (e: 'delete'): void
  (e: 'edit'): void
}>()

const backgroundColor = computed(() => {
  return (props.cardInfo?.backgroundColor ? props.cardInfo.backgroundColor : props.cardInfo?.icon?.backgroundColor) || '#2a2a2a6b'
})

function deleteItem() {
  emit('delete')
}

function editItem() {
  emit('edit')
}
</script>

<template>
  <div class="item-card-container w-full">
    <!-- 普通图标 -->
    <template v-if="cardInfo.cardType === PanelCardType.Normal || !cardInfo.cardType">
      <NormalCard
        :sort-status="sortStatus"
        :card-type-style="cardStyle"
        :background-color="backgroundColor"
        :icon-text-icon-hide-title="iconTextIconHideTitle || false"
        :icon-text-color="iconTextColor"
        :icon-text-info-hide-description="iconTextInfoHideDescription || false"
        :icon-text="cardInfo?.title"
        :item-info="cardInfo"
        :card-style="cardStyle"
        @delete="deleteItem"
        @edit="editItem"
      />
    </template>

    <!-- 小图标卡片（xygalaxy 风紧凑小图标，强制 icon 风格渲染，不受分组详情风格影响） -->
    <template v-else-if="cardInfo.cardType === PanelCardType.IconCard">
      <NormalCard
        :sort-status="sortStatus"
        :card-type-style="PanelPanelConfigStyleEnum.icon"
        :background-color="backgroundColor"
        :icon-text-icon-hide-title="iconTextIconHideTitle || false"
        :icon-text-color="iconTextColor"
        :icon-text-info-hide-description="iconTextInfoHideDescription || false"
        :icon-text="cardInfo?.title"
        :item-info="cardInfo"
        :card-style="PanelPanelConfigStyleEnum.icon"
        @delete="deleteItem"
        @edit="editItem"
      />
    </template>

    <!-- 内置应用 -->
    <template v-else-if="cardInfo.cardType === PanelCardType.BuiltInApp">
      <BuiltInApp
        :sort-status="sortStatus"
        :card-type-style="cardStyle"
        :background-color="backgroundColor"
        :icon-text-icon-hide-title="iconTextIconHideTitle || false"
        :icon-text-color="iconTextColor"
        :icon-text-info-hide-description="iconTextInfoHideDescription || false"
        :icon-text="cardInfo?.title"
        :item-info="cardInfo"
        :card-style="cardStyle"
        @delete="deleteItem"
        @edit="editItem"
      />
    </template>

    <!-- docker -->
    <template v-else-if="cardInfo.cardType === PanelCardType.Docker">
      <DockerCard
        :sort-status="sortStatus"
        :card-type-style="cardStyle"
        :background-color="backgroundColor"
        :icon-text-icon-hide-title="iconTextIconHideTitle || false"
        :icon-text-color="iconTextColor"
        :icon-text-info-hide-description="iconTextInfoHideDescription || false"
        :icon-text="cardInfo?.title"
        :item-info="cardInfo"
        :card-style="cardStyle"
        @delete="deleteItem"
        @edit="editItem"
      />
    </template>
  </div>
</template>
