<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { fuzzyFilter, handleImgError, placeholderSrc } from '@/lib/data'
import type { SearchOption } from '@/types'

const props = withDefaults(defineProps<{
  options: SearchOption[]
  placeholder: string
  accent?: string
}>(), {
  accent: '#35d6c6',
})

const model = defineModel<SearchOption | null>({ required: true })

const root = useTemplateRef<HTMLElement>('root')
const input = useTemplateRef<HTMLInputElement>('input')
const query = shallowRef('')
const open = shallowRef(false)
const active = shallowRef(0)

const listId = `search-options-${Math.random().toString(36).slice(2, 8)}`
const results = computed(() => fuzzyFilter(query.value, props.options, (o) => o.label, 30))
const activeId = computed(() => (results.value[active.value] ? `${listId}-${active.value}` : undefined))

const valueStyle = computed(() => ({
  borderColor: 'rgba(53,214,198,0.35)',
  background: 'rgba(53,214,198,0.05)',
}))

watch(query, () => { active.value = 0 })

function badgeStyle(option: SearchOption) {
  const c = option.badgeColor || props.accent || '#aaa'
  return { background: `${c}2e`, color: c }
}

function iconSrc(option: SearchOption): string {
  return option.icon || placeholderSrc(option.badgeColor || props.accent)
}

function select(option: SearchOption): void {
  query.value = ''
  open.value = false
  model.value = option
}

function clearValue(): void {
  query.value = ''
  open.value = false
  model.value = null
}

async function clearQuery(): Promise<void> {
  query.value = ''
  open.value = true
  await nextTick()
  input.value?.focus()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    active.value = Math.min(active.value + 1, results.value.length - 1)
    open.value = true
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = Math.max(active.value - 1, 0)
    open.value = true
  } else if (event.key === 'Enter' && results.value[active.value]) {
    event.preventDefault()
    select(results.value[active.value])
  } else if (event.key === 'Escape') {
    open.value = false
  }
}

function onDocumentMouseDown(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('mousedown', onDocumentMouseDown))
onUnmounted(() => document.removeEventListener('mousedown', onDocumentMouseDown))
</script>

<template>
  <div ref="root" class="relative">
    <div v-if="model" class="flex h-[44px] w-full items-center gap-[9px] rounded-btn border border-line bg-surface-2 px-[10px] text-ink outline-none transition-colors focus-within:border-accent/60" :style="valueStyle">
      <img :src="iconSrc(model)" :alt="model.label" width="28" height="28" class="h-[28px] w-[28px] flex-none rounded-chip object-cover" @error="handleImgError($event, model.badgeColor || accent)">
      <span class="flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px]">{{ model.label }}</span>
      <span v-if="model.badge" class="flex-none rounded-chip px-[6px] py-[2px] text-[10px] font-semibold" :style="badgeStyle(model)">{{ model.badge }}</span>
      <button type="button" class="grid h-[20px] w-[20px] flex-none place-items-center rounded-chip bg-transparent text-muted transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" :aria-label="`清除${placeholder}`" @click.stop="clearValue">
        <AppIcon name="close" class="block h-3 w-3" />
      </button>
    </div>

    <div v-else class="relative">
      <input
        ref="input"
        v-model="query"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        :name="placeholder"
        :aria-label="placeholder"
        :placeholder="placeholder"
        :aria-expanded="open && !model && results.length > 0"
        :aria-controls="listId"
        :aria-activedescendant="activeId"
        aria-autocomplete="list"
        class="h-[44px] w-full items-center gap-[9px] rounded-btn border border-line bg-surface-2 px-[10px] text-ink outline-none transition-colors placeholder:text-muted/60 focus-visible:border-accent/60 focus-visible:bg-surface-2"
        @focus="open = true"
        @input="open = true"
        @keydown="onKeydown"
      >
      <button v-if="query" type="button" class="absolute right-2 top-1/2 grid h-[20px] w-[20px] -translate-y-1/2 place-items-center rounded-chip bg-transparent text-muted transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" :aria-label="`清空${placeholder}`" @click="clearQuery">
        <AppIcon name="close" class="block h-3 w-3" />
      </button>
    </div>

    <ul v-if="open && !model && results.length" :id="listId" role="listbox" class="absolute left-0 right-0 top-[calc(100%+4px)] z-[60] m-0 max-h-[300px] list-none overflow-y-auto rounded-btn border border-line bg-surface-2 p-[4px] shadow-[0_16px_40px_rgba(0,0,0,0.5)]">
      <li v-for="(option, i) in results" :id="`${listId}-${i}`" :key="option.id" role="option" :aria-selected="i === active">
        <button
          type="button"
          class="flex w-full items-center gap-[9px] rounded-chip border-0 bg-transparent px-[8px] py-[7px] text-left text-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          :class="i === active ? 'bg-accent/15 text-ink' : 'hover:bg-white/5'"
          @mousedown.prevent="select(option)"
          @mouseenter="active = i"
        >
          <img :src="iconSrc(option)" :alt="option.label" width="25" height="25" class="h-[25px] w-[25px] flex-none rounded-chip object-cover" @error="handleImgError($event, option.badgeColor || accent)">
          <span class="flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px]">{{ option.label }}</span>
          <span v-if="option.badge" class="flex-none rounded-chip px-[6px] py-[2px] text-[10px] font-semibold" :style="badgeStyle(option)">{{ option.badge }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
