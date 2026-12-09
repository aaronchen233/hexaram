<script setup lang="ts">
import { computed } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { byPickRate, pct } from '@/lib/data'
import type { Champion } from '@/types'

const props = defineProps<{ champion: Champion }>()
const rows = computed(() => byPickRate(props.champion.summonerSpells ?? []))
</script>

<template>
  <PanelCard v-if="rows.length" title="召唤师技能" icon="zap" subtitle="按选取率排序">
    <div class="flex flex-col">
      <div v-for="(spell, i) in rows" :key="spell.spells.join('-')" class="flex min-h-[38px] items-center gap-x-[9px] border-b border-line/60 py-[7px] last:border-b-0">
        <span class="w-[22px] flex-none font-mono text-[11px] text-muted">#{{ i + 1 }}</span>
        <div class="flex flex-none gap-[4px]">
          <img v-for="(icon, j) in spell.icons" :key="icon" class="h-[26px] w-[26px] rounded-chip border border-line object-cover" :src="icon" :alt="spell.spells[j] || ''" :title="spell.spells[j] || ''" width="26" height="26">
        </div>
        <span class="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12px]">{{ spell.spells.join(' + ') }}</span>
        <span v-if="spell.pickRate != null || spell.winRate != null" class="flex-none whitespace-nowrap text-right text-[10.5px] tabular-nums text-muted">选 {{ pct(spell.pickRate) }} · 胜 {{ pct(spell.winRate) }}</span>
      </div>
    </div>
  </PanelCard>
</template>
