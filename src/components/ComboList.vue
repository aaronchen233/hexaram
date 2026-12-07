<script setup lang="ts">
import { computed } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { augmentIcon, byWinRate, handleImgError, pct, RARITY_COLOR } from '@/lib/data'
import type { AugmentInfo, AugmentMap, Champion } from '@/types'

const props = defineProps<{ champion: Champion; augMap: AugmentMap }>()

const rows = computed(() => byWinRate(props.champion.combos ?? []))

function infoFor(id: number): AugmentInfo | null {
  return props.augMap[String(id)] ?? null
}
</script>

<template>
  <PanelCard v-if="rows.length" :title="`${champion.name} · 推荐组合`" icon="layers" subtitle="按组合胜率排序">
    <div class="flex flex-col">
      <div v-for="(combo, i) in rows" :key="combo.ids.join('-')" class="flex min-h-[38px] flex-wrap items-center gap-x-[9px] gap-y-[3px] border-b border-line/60 py-[7px] last:border-b-0 md:flex-nowrap">
        <span class="w-[22px] flex-none font-mono text-[11px] text-muted">{{ i + 1 }}</span>
        <div class="flex flex-none pl-[4px]">
          <img
            v-for="(id, j) in combo.ids"
            :key="id"
            class="-ml-[4px] h-[26px] w-[26px] rounded-chip border-2 border-surface object-cover"
            :src="augmentIcon(id)"
            :alt="combo.names[j] || `#${id}`"
            width="26"
            height="26"
            @error="handleImgError($event, RARITY_COLOR[infoFor(id)?.rarity ?? 1] || '#888')"
          >
        </div>
        <span class="flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12px]">{{ combo.names.join(' + ') }}</span>
        <span class="w-full flex-none pl-[30px] text-left text-[10.5px] tabular-nums text-muted md:w-auto md:pl-0 md:text-right">胜 {{ pct(combo.winRate) }}<template v-if="combo.games != null"> · {{ combo.games }} 场</template></span>
      </div>
    </div>
  </PanelCard>
</template>
