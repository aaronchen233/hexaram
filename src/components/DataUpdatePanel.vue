<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import PanelCard from '@/components/PanelCard.vue'
import { useDataUpdate } from '@/composables/useDataUpdate'

const emit = defineEmits<{ updated: [] }>()
const logBox = useTemplateRef<HTMLElement>('logBox')

const { logs, running, status, error, start, cancel } = useDataUpdate(() => emit('updated'))
const isStaticDeploy = __STATIC_DEPLOY__

const statusText = {
  idle: '尚未更新',
  running: '更新中',
  success: '更新成功',
  failed: '更新失败',
  cancelled: '已取消',
} as const

const statusClass = {
  idle: 'border-line text-muted',
  running: 'border-warn/40 bg-warn/10 text-warn',
  success: 'border-ok/40 bg-ok/10 text-ok',
  failed: 'border-danger/40 bg-danger/10 text-danger',
  cancelled: 'text-muted',
} as const

watch(logs, async () => {
  await nextTick()
  if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
})
</script>

<template>
  <PanelCard title="数据更新" icon="database" subtitle="从数据源重新抓取并校验">
    <template #extra>
      <span role="status" aria-live="polite" class="rounded-chip border px-[8px] py-[2px] font-mono text-[10px]" :class="statusClass[status]">{{ statusText[status] }}</span>
    </template>

    <!-- 静态托管（Vercel）没有本地更新接口，数据由 GitHub Actions 每晚自动更新 -->
    <div v-if="isStaticDeploy" class="flex flex-col gap-[8px]">
      <div class="flex items-start gap-[8px] rounded-btn border border-line bg-surface-2 px-[11px] py-[10px]">
        <AppIcon name="clock" class="mt-[1px] block h-4 w-4 shrink-0 text-accent" />
        <div class="min-w-0">
          <p class="m-0 text-xs font-semibold text-ink">数据每晚自动更新</p>
          <p class="mb-0 mt-[3px] text-[11px] leading-[1.55] text-muted">
            线上版本由 GitHub Actions 每日凌晨抓取三个数据源并自动发布，无需手动操作。
          </p>
        </div>
      </div>
      <p class="mb-0 text-[10px] text-muted">本地运行时可使用「更新数据」按钮立即抓取。</p>
    </div>

    <div v-else class="flex gap-[8px]">
      <button type="button" class="inline-flex min-h-[36px] items-center justify-center gap-[7px] rounded-btn border border-accent bg-accent px-[14px] text-xs font-semibold text-ground transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface" :disabled="running" @click="start">
        <AppIcon :name="running ? 'refresh' : 'database'" class="block h-4 w-4" />
        {{ running ? '正在更新…' : '更新数据' }}
      </button>
      <button v-if="running" type="button" class="inline-flex min-h-[36px] items-center justify-center gap-[7px] rounded-btn border border-line bg-surface-2 px-[14px] text-xs font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" @click="cancel">取消</button>
    </div>

    <template v-if="!isStaticDeploy">
      <p v-if="error" role="alert" class="mt-[10px] flex items-center gap-[6px] text-[11px] text-danger">
        <AppIcon name="alert" class="block h-[13px] w-[13px]" />{{ error }}
      </p>

      <div ref="logBox" role="log" aria-label="更新日志" class="mt-3 max-h-[210px] overflow-y-auto rounded-btn border border-line bg-ground px-[10px] py-[9px] font-mono text-[10.5px] leading-[1.6] text-muted">
        <p v-if="!logs.length" class="m-0">点击「更新数据」后，这里会实时显示抓取与校验进度。</p>
        <p v-for="(line, i) in logs" :key="i" class="m-0 whitespace-pre-wrap break-words">{{ line }}</p>
      </div>

      <p class="mb-0 mt-[9px] text-[10px] text-muted">更新完成后页面会自动重新载入数据，无需重启。</p>
    </template>
  </PanelCard>
</template>
