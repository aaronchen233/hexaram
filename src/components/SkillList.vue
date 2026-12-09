<script setup lang="ts">
import { computed } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { byPickRate, pct } from '@/lib/data'
import type { Champion } from '@/types'

const props = defineProps<{ champion: Champion }>()
const rows = computed(() => byPickRate(props.champion.skillOrders ?? []))
</script>

<template>
  <PanelCard v-if="rows.length" title="技能加点" icon="route" subtitle="按选取率排序">
    <div class="flex flex-col">
      <div v-for="(skill, i) in rows" :key="skill.order" class="flex min-h-[38px] items-center gap-x-[9px] border-b border-line/60 py-[7px] last:border-b-0">
        <span class="w-[22px] flex-none font-mono text-[11px] text-muted">#{{ i + 1 }}</span>
        <span class="min-w-0 flex-1 truncate text-[12px] font-semibold">{{ skill.order }}</span>
        <span v-if="skill.pickRate != null || skill.winRate != null" class="flex-none whitespace-nowrap text-right text-[10.5px] tabular-nums text-muted">选 {{ pct(skill.pickRate) }} · 胜 {{ pct(skill.winRate) }}</span>
      </div>
    </div>
  </PanelCard>
</template>
