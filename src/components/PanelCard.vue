<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  icon?: 'swords' | 'sparkles' | 'layers' | 'zap' | 'route' | 'database' | 'upload' | 'shield'
  subtitle?: string
}>(), {
  title: '',
  icon: 'sparkles',
  subtitle: '',
})
</script>

<template>
  <section class="relative z-0 shrink-0 rounded-panel border border-line bg-surface focus-within:z-50">
    <header v-if="title" class="flex flex-wrap items-center gap-x-[9px] gap-y-2 border-b border-line px-[14px] py-[11px]">
      <span class="h-[14px] w-[3px] flex-none rounded-[1px] bg-accent"></span>
      <div class="min-w-[110px] flex-1">
        <h2 class="m-0 text-[13px] font-bold leading-tight text-ink">{{ title }}</h2>
        <p v-if="subtitle" class="mb-0 mt-[2px] text-[10.5px] leading-tight text-muted">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.extra" class="w-full min-w-0 md:w-auto"><slot name="extra" /></div>
    </header>
    <div class="p-[14px]"><slot /></div>
  </section>
</template>
