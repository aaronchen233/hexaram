<script setup lang="ts">
import { computed } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { RARITY_COLOR, augmentIcon, handleImgError, pct } from '@/lib/data'
import type { AugmentInfo, Champion, ChampionAugment } from '@/types'

const props = defineProps<{
  champion: Champion | null
  picked: Array<AugmentInfo | null>
}>()

const rows = computed(() => {
  const rankById = new Map<number, ChampionAugment>()
  props.champion?.augments.forEach((a) => rankById.set(a.id, a))
  return props.picked
    .filter((a): a is AugmentInfo => !!a)
    .map((info) => ({ info, rank: rankById.get(Number(info.id)) ?? null }))
    .sort((x, y) => (x.rank?.rank ?? 9999) - (y.rank?.rank ?? 9999))
})

function colorOf(info: AugmentInfo): string {
  return RARITY_COLOR[info.rarity] || '#888'
}
</script>

<template>
  <PanelCard v-if="rows.length" title="已选海克斯排名" icon="shield" :subtitle="champion ? `按 ${champion.name} 的推荐榜排名` : '选择英雄后显示具体排名'">
    <div class="flex flex-col gap-2">
      <div
        v-for="(row, i) in rows"
        :key="row.info.id"
        class="flex items-center gap-x-[10px] border-l-2 border-accent bg-surface-2 px-[10px] py-[9px]"
      >
        <span class="grid h-6 w-6 flex-none place-items-center rounded-chip bg-white/5 font-mono text-[11px] text-muted" :class="i === 0 && row.rank ? '!bg-accent/15 !text-accent' : ''">{{ i + 1 }}</span>
        <img class="h-9 w-9 flex-none rounded-chip object-cover" :src="augmentIcon(row.info.id)" :alt="row.info.name" width="36" height="36" @error="handleImgError($event, colorOf(row.info))">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-[7px] text-[12.5px] font-semibold">
            <span class="truncate">{{ row.info.name }}</span>
            <span class="flex-none rounded-chip px-[5px] py-[1px] text-[9.5px]" :style="{ color: colorOf(row.info), background: `${colorOf(row.info)}18` }">{{ row.info.rarityName }}</span>
          </div>
          <p class="mb-0 mt-[3px] overflow-hidden text-ellipsis whitespace-nowrap text-[10.5px] text-muted">{{ row.info.desc }}</p>
        </div>
        <div v-if="champion" class="flex-none text-right text-[11px]">
          <template v-if="row.rank">
            <strong class="font-mono text-accent">#{{ row.rank.rank }}<span v-if="row.rank.tier" class="text-muted"> · T{{ row.rank.tier }}</span></strong>
            <small class="mt-[2px] block whitespace-nowrap tabular-nums text-muted">胜率 {{ pct(row.rank.winRate) }} · 选取 {{ pct(row.rank.pickRate) }}</small>
          </template>
          <span v-else class="text-muted">未上榜</span>
        </div>
      </div>
    </div>
  </PanelCard>
</template>
