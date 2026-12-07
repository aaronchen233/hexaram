<script setup lang="ts">
import { computed } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { RARITY_COLOR, TIER_COLOR, augmentIcon, handleImgError, pct } from '@/lib/data'
import type { AugmentMap, Champion } from '@/types'

const props = defineProps<{ champion: Champion; augMap: AugmentMap }>()

const rows = computed(() => [...props.champion.augments]
  .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
  .map((entry) => ({
    entry,
    info: props.augMap[String(entry.id)] ?? null,
  })))
</script>

<template>
  <PanelCard v-if="rows.length" :title="`${champion.name} · 海克斯推荐榜`" icon="sparkles" subtitle="按推荐排名排序">
    <div class="flex max-h-[420px] flex-col overflow-y-auto pr-1">
      <div v-for="row in rows" :key="row.entry.id" class="flex min-h-[38px] items-center gap-x-[9px] border-b border-line/60 py-[7px] last:border-b-0">
        <span class="w-[28px] flex-none font-mono text-[11px] text-muted">#{{ row.entry.rank }}</span>
        <img
          v-if="row.info"
          class="h-[26px] w-[26px] flex-none rounded-chip object-cover"
          :src="augmentIcon(row.entry.id)"
          :alt="row.info.name"
          width="26"
          height="26"
          @error="handleImgError($event, RARITY_COLOR[row.info.rarity] || '#888')"
        >
        <span class="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12px]">{{ row.info?.name ?? `#${row.entry.id}` }}</span>
        <span class="flex-none whitespace-nowrap text-right text-[10.5px] tabular-nums text-muted">胜 {{ pct(row.entry.winRate) }} · 选 {{ pct(row.entry.pickRate) }}</span>
        <span v-if="row.entry.tier" class="flex-none rounded-chip border px-[5px] py-[1px] font-mono text-[9.5px]" :style="{ color: TIER_COLOR[String(row.entry.tier)] || '#aaa', borderColor: `${TIER_COLOR[String(row.entry.tier)] || '#aaa'}44` }">
          T{{ row.entry.tier }}
        </span>
      </div>
    </div>
  </PanelCard>
</template>
