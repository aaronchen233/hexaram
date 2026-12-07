<script setup lang="ts">
import { useTemplateRef } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import PanelCard from '@/components/PanelCard.vue'
import SearchSelect from '@/components/SearchSelect.vue'
import { RARITY_COLOR } from '@/lib/data'
import type { SearchOption } from '@/types'

const props = defineProps<{
  options: SearchOption[]
  picked: Array<SearchOption | null>
  busy: boolean
  ocrMsg: string
  previewUrl: string
}>()

const emit = defineEmits<{
  'update:picked': [payload: { index: number; value: SearchOption | null }]
  recognize: [file: File]
}>()

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

function accentFor(index: number): string {
  return props.picked[index]?.badgeColor || RARITY_COLOR[1]
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('recognize', file)
  input.value = ''
}
</script>

<template>
  <PanelCard title="选择海克斯" icon="sparkles" subtitle="三选一推荐，可直接截图识别">
    <div class="flex flex-col gap-[9px]">
      <div v-for="i in 3" :key="i" class="flex items-center gap-[10px]">
        <label class="w-[52px] flex-none text-[11px] text-white/35">海克斯 {{ i }}</label>
        <div class="min-w-0 flex-1">
          <SearchSelect
            :model-value="picked[i - 1]"
            :options="options"
            :placeholder="`搜索海克斯 ${i}`"
            :accent="accentFor(i - 1)"
            @update:model-value="emit('update:picked', { index: i - 1, value: $event })"
          />
        </div>
      </div>
    </div>

    <div class="mt-[14px] border-t border-line pt-[14px]">
      <input ref="fileInput" type="file" accept="image/*" class="pointer-events-none absolute h-px w-px opacity-0" @change="onFileChange">

      <button type="button" class="flex w-full items-center gap-[9px] rounded-btn border border-dashed border-line bg-surface-2 px-[12px] py-[11px] text-left text-ink transition hover:border-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" :disabled="busy" @click="fileInput?.click()">
        <span class="grid h-7 w-7 place-items-center rounded-chip bg-accent/10 text-accent"><AppIcon name="upload" class="block h-4 w-4" /></span>
        <span class="text-[12.5px]">{{ busy ? '正在识别截图…' : '上传海克斯截图' }}</span>
        <small class="ml-auto text-[10px] text-muted">或直接 Ctrl+V 粘贴</small>
      </button>

      <p v-if="ocrMsg" role="status" aria-live="polite" class="mb-0 mt-[9px] text-[11px] leading-relaxed text-accent">{{ ocrMsg }}</p>
      <p v-else class="mb-0 mt-[9px] text-[11px] text-muted">截图仅在本地识别，不会上传。</p>

      <img v-if="previewUrl" :src="previewUrl" alt="截图预览" class="mt-3 block max-h-[220px] w-full rounded-btn border border-line object-cover opacity-80">
    </div>
  </PanelCard>
</template>
