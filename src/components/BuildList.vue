<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PanelCard from '@/components/PanelCard.vue'
import { byPickRate, pct } from '@/lib/data'
import type { Champion } from '@/types'

const props = defineProps<{ champion: Champion }>()

const tab = ref(0)
watch(() => props.champion.id, () => { tab.value = 0 })

const builds = computed(() => (props.champion.builds ?? []).map((b) => ({
  ...b,
  core: byPickRate(b.core ?? []),
})))
const current = computed(() => builds.value[Math.min(tab.value, builds.value.length - 1)] ?? null)
</script>

<template>
  <PanelCard v-if="current" title="装备配置" icon="swords" subtitle="按选取率排序的核心装备">
    <template #extra>
      <div v-if="builds.length > 1" class="flex flex-wrap gap-x-4 gap-y-1 border-b border-line">
        <button
          v-for="(build, i) in builds"
          :key="i"
          type="button"
          class="-mb-px border-b-2 border-transparent bg-transparent px-[2px] pb-[6px] text-[11px] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          :class="i === tab ? '!border-accent font-semibold !text-ink' : ''"
          @click="tab = i"
        >
          {{ build.tags.join(' · ') || `流派 ${i + 1}` }}
          <span v-if="build.winRate != null" class="ml-[4px] font-mono text-[10px] text-muted">{{ build.winRate.toFixed(1) }}%</span>
        </button>
      </div>
    </template>

    <div>
      <h3 class="mb-[7px] text-[10.5px] font-semibold tracking-[0.06em] text-muted">核心装备</h3>
      <div class="flex flex-col">
        <div v-for="(row, i) in current.core" :key="i" class="flex min-h-[44px] items-center gap-x-[9px] border-b border-line/60 py-[7px] last:border-b-0">
          <span class="w-[22px] flex-none font-mono text-[11px] text-muted">#{{ i + 1 }}</span>
          <div class="flex min-w-0 flex-1 flex-wrap gap-[4px]">
            <img v-for="item in row.items" :key="item.name" class="h-8 w-8 rounded-chip border border-line object-cover" :src="item.icon" :alt="item.name" :title="item.name" width="32" height="32">
          </div>
          <span class="flex-none whitespace-nowrap text-right text-[10.5px] tabular-nums text-muted">胜 {{ pct(row.winRate) }} · 选 {{ pct(row.pickRate) }}</span>
        </div>
      </div>
    </div>

    <div v-if="current.situational?.length" class="mt-[14px]">
      <h3 class="mb-[7px] text-[10.5px] font-semibold tracking-[0.06em] text-muted">情境装备</h3>
      <div class="flex flex-wrap gap-[4px]">
        <img v-for="item in current.situational" :key="item.name" class="h-8 w-8 rounded-chip border border-line object-cover" :src="item.icon" :alt="item.name" :title="item.name" width="32" height="32">
      </div>
    </div>

    <div v-if="current.starters?.length" class="mt-[14px]">
      <h3 class="mb-[7px] text-[10.5px] font-semibold tracking-[0.06em] text-muted">出门装</h3>
      <div class="flex flex-col">
        <div v-for="(row, i) in current.starters" :key="i" class="flex min-h-[44px] items-center gap-[9px] border-b border-line/60 py-[7px] last:border-b-0">
          <span class="w-[22px] flex-none font-mono text-[11px] text-muted">#{{ i + 1 }}</span>
          <div class="flex flex-1 flex-wrap gap-[4px]">
            <img v-for="item in row.items" :key="item.name" class="h-8 w-8 rounded-chip border border-line object-cover" :src="item.icon" :alt="item.name" :title="item.name" width="32" height="32">
          </div>
        </div>
      </div>
    </div>
  </PanelCard>
</template>
