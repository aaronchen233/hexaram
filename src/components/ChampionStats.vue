<script setup lang="ts">
import { computed } from 'vue'
import { TIER_COLOR, pct } from '@/lib/data'
import type { Champion } from '@/types'

const props = defineProps<{ champion: Champion; total: number }>()

const stats = computed(() => [
  { label: '强度', value: props.champion.tier ? `T${props.champion.tier}` : '—', color: TIER_COLOR[props.champion.tier || ''] || '#e8efed' },
  { label: '胜率', value: pct(props.champion.winRate), color: '#e8efed' },
  { label: '选取率', value: pct(props.champion.pickRate), color: '#e8efed' },
  { label: '排名', value: props.champion.rank ? `#${props.champion.rank}` : '—', color: '#e8efed' },
])
</script>

<template>
  <div class="grid grid-cols-2 divide-x divide-line rounded-panel border border-line bg-surface md:grid-cols-4">
    <div v-for="stat in stats" :key="stat.label" class="px-[14px] py-[13px]">
      <span class="block text-[10.5px] tracking-[0.06em] text-muted">{{ stat.label }}</span>
      <strong class="mt-[3px] block text-[22px] font-semibold leading-none tabular-nums" :style="{ color: stat.color }">{{ stat.value }}</strong>
      <span v-if="stat.label === '排名'" class="text-[10px] text-muted">/ {{ total }} 英雄</span>
    </div>
  </div>
</template>
