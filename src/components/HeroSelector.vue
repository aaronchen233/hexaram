<script setup lang="ts">
import PanelCard from '@/components/PanelCard.vue'
import SearchSelect from '@/components/SearchSelect.vue'
import type { SearchOption } from '@/types'

defineProps<{
  options: SearchOption[]
}>()

const model = defineModel<SearchOption | null>({ required: true })
</script>

<template>
  <PanelCard title="选择英雄" icon="swords" subtitle="输入英雄名，支持模糊搜索">
    <SearchSelect
      v-model="model"
      :options="options"
      placeholder="例如：亚索、崔斯特"
      accent="#35d6c6"
    />
  </PanelCard>
</template>
