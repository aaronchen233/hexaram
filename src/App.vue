<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import AugmentPicker from '@/components/AugmentPicker.vue'
import AugmentRanking from '@/components/AugmentRanking.vue'
import BuildList from '@/components/BuildList.vue'
import ComboList from '@/components/ComboList.vue'
import DataUpdatePanel from '@/components/DataUpdatePanel.vue'
import HeroSelector from '@/components/HeroSelector.vue'
import PickedRanking from '@/components/PickedRanking.vue'
import SkillList from '@/components/SkillList.vue'
import SpellList from '@/components/SpellList.vue'
import {
  detectCards,
  loadImageFromFile,
  ocrErrorMessage,
  recognizeAugments,
} from '@/composables/useScreenshotOcr'
import {
  loadSiteData,
  toAugmentOption,
  toAugmentOptions,
  toChampionOptions,
} from '@/lib/data'
import type { AugmentMap, Champion, SearchOption } from '@/types'

const champions = ref<Champion[]>([])
const augMap = ref<AugmentMap>({})
const loading = shallowRef(true)
const loadError = shallowRef('')

const championOption = shallowRef<SearchOption | null>(null)
const pickedOptions = ref<Array<SearchOption | null>>([null, null, null])

const ocrBusy = shallowRef(false)
const ocrMsg = shallowRef('')
const previewUrl = shallowRef('')

const championOptions = computed(() => toChampionOptions(champions.value))
const augmentOptions = computed(() => toAugmentOptions(augMap.value))

const champion = computed(() => {
  if (!championOption.value) return null
  return champions.value.find((c) => String(c.id) === String(championOption.value?.id)) ?? null
})

const pickedAugments = computed(() => pickedOptions.value.map((option) => {
  if (!option) return null
  if (option.augment) return option.augment
  return augMap.value[String(option.id)] ?? null
}))

const sourceLine = computed(() => {
  const patch = champion.value?.version || champions.value[0]?.version || '26.22'
  return `ARAMGG · Hexdata · ARAMKit（${patch}）`
})

async function loadData(cacheBust = 0, showLoading = true): Promise<void> {
  // 更新数据后的刷新不进入 loading 态，避免 v-if 卸载整页导致 DataUpdatePanel
  // 的日志/成功状态丢失，也避免页面闪一下
  if (showLoading) loading.value = true
  loadError.value = ''
  try {
    const result = await loadSiteData(cacheBust)
    champions.value = result.champions
    augMap.value = result.augMap

    if (championOption.value) {
      const found = result.champions.find((c) => String(c.id) === String(championOption.value?.id))
      championOption.value = found ? toChampionOptions([found])[0] : null
    }
    pickedOptions.value = pickedOptions.value.map((option) => {
      if (!option) return null
      const info = result.augMap[String(option.id)]
      return info ? toAugmentOption(info) : null
    })
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err)
  } finally {
    if (showLoading) loading.value = false
  }
}

function releasePreview(): void {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

async function recognize(file: File): Promise<void> {
  releasePreview()
  ocrBusy.value = true
  try {
    const loaded = await loadImageFromFile(file)
    previewUrl.value = loaded.url
    ocrMsg.value = '正在定位卡牌…'
    const cards = detectCards(loaded.image)
    const results = await recognizeAugments(
      loaded.image,
      cards,
      Object.values(augMap.value),
      (msg) => { ocrMsg.value = msg },
    )
    pickedOptions.value = results.map((r) => (r.augment ? toAugmentOption(r.augment) : null))
    const ok = results.filter((r) => r.augment).length
    ocrMsg.value = ok === 3
      ? '识别完成，已填入三个海克斯；如有出入可直接手动修改。'
      : `识别到 ${ok}/3 个海克斯，其余请手动选择。`
  } catch (err) {
    ocrMsg.value = ocrErrorMessage(err, location.protocol)
  } finally {
    ocrBusy.value = false
  }
}

function onPickedChange(payload: { index: number; value: SearchOption | null }): void {
  pickedOptions.value[payload.index] = payload.value
}

function onPaste(event: ClipboardEvent): void {
  const items = event.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (!item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) {
      event.preventDefault()
      void recognize(file)
    }
    break
  }
}

async function onDataUpdated(): Promise<void> {
  await loadData(Date.now(), false)
  ocrMsg.value = '数据已更新，推荐内容已刷新。'
}

onMounted(() => {
  void loadData()
  window.addEventListener('paste', onPaste)
})

onUnmounted(() => {
  window.removeEventListener('paste', onPaste)
  releasePreview()
})
</script>

<template>
  <div class="relative mx-auto min-h-screen max-w-[1480px] px-[14px] pb-12 pt-5 md:px-6 md:pb-[72px] md:pt-7">
    <header class="relative mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-4 md:mb-7">
      <span class="grid h-9 w-9 flex-none place-items-center rounded-[6px] border border-accent/40 bg-accent/10 text-[13px] font-bold text-accent">H</span>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-baseline gap-x-[10px] gap-y-[2px]">
          <h1 class="m-0 text-[17px] font-bold leading-tight tracking-tight text-ink md:text-[19px]">海克斯大乱斗助手</h1>
          <span class="font-mono text-[10px] tracking-[0.12em] text-accent/80">ARAM · HEXTECH</span>
        </div>
        <div class="mt-[3px] flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
          <span>数据来源：{{ sourceLine }}</span>
          <span class="text-accent/70">本机运行 · 截图不上传</span>
        </div>
      </div>
      <span class="hidden rounded-[4px] border border-line px-2 py-[3px] font-mono text-[10px] text-muted sm:inline">v{{ champion?.version || champions[0]?.version || '—' }}</span>
    </header>

    <div v-if="loading" role="status" aria-live="polite" class="mx-auto my-20 max-w-[560px] rounded-panel border border-line bg-surface p-7 text-center text-muted">
      <span class="mr-[10px] inline-block h-[18px] w-[18px] animate-spin rounded-full border-2 border-line border-t-accent align-[-4px]"></span>
      正在加载本地数据…
    </div>

    <div v-else-if="loadError" role="alert" class="mx-auto my-20 max-w-[560px] rounded-panel border border-line bg-surface p-7 text-center text-muted">
      <strong class="text-base text-danger">数据加载失败</strong>
      <p class="break-all">{{ loadError }}</p>
      <button type="button" class="mt-4 inline-flex min-h-[38px] items-center justify-center rounded-btn border border-line bg-surface-2 px-4 text-xs font-semibold text-ink transition-colors hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" @click="loadData()">重试</button>
    </div>

    <main v-else class="grid grid-cols-1 items-start gap-5 lg:flex lg:gap-5">
      <aside class="order-1 flex w-full flex-col gap-3 lg:w-[340px] lg:shrink-0">
        <HeroSelector
          v-model="championOption"
          :options="championOptions"
        />
        <AugmentPicker
          :options="augmentOptions"
          :picked="pickedOptions"
          :busy="ocrBusy"
          :ocr-msg="ocrMsg"
          :preview-url="previewUrl"
          @update:picked="onPickedChange"
          @recognize="recognize"
        />
        <div class="hidden lg:block">
          <DataUpdatePanel @updated="onDataUpdated" />
        </div>
      </aside>

      <section class="order-2 flex min-w-0 flex-1 flex-col gap-4">
        <template v-if="champion">
          <PickedRanking :champion="champion" :picked="pickedAugments" />

          <div class="flex items-center gap-3 border-l-2 border-accent bg-surface py-2 pl-3 pr-3">
            <img :src="champion.icon" :alt="champion.name" width="52" height="52" class="h-[52px] w-[52px] rounded-btn border border-line object-cover">
            <div class="min-w-0">
              <span class="block text-[10px] tracking-[0.08em] text-muted">当前英雄 · CURRENT PICK</span>
              <h2 class="m-0 mt-[2px] truncate text-[17px] font-bold text-ink">{{ champion.name }}</h2>
            </div>
            <span v-if="champion.tier" class="ml-auto flex-none rounded-[4px] border border-line bg-surface-2 px-2 py-[3px] font-mono text-[11px] text-ink">T{{ champion.tier }}</span>
          </div>

          <AugmentRanking :champion="champion" :aug-map="augMap" />
          <ComboList :champion="champion" :aug-map="augMap" />
          <BuildList :champion="champion" />
          <SpellList :champion="champion" />
          <SkillList :champion="champion" />
        </template>

        <div v-else class="rounded-panel border border-dashed border-line bg-surface px-6 py-[80px] text-center">
          <div class="mx-auto mb-4 grid h-10 w-10 place-items-center rounded-[6px] border border-accent/30 bg-accent/10 font-mono text-lg text-accent">⌁</div>
          <h2 class="mb-2 mt-0 text-base font-semibold text-ink">先选择一个英雄</h2>
          <p class="my-[6px] text-xs text-muted">选择英雄后，这里会展示海克斯推荐榜、组合、出装、召唤师技能和加点推荐。</p>
          <p class="my-[6px] text-xs text-muted">也可以上传或粘贴三选一截图，自动识别海克斯。</p>
        </div>
      </section>

      <div class="order-3 w-full lg:hidden">
        <DataUpdatePanel @updated="onDataUpdated" />
      </div>
    </main>
  </div>
</template>

<style>
@import "tailwindcss";

@theme {
  --color-ground: #0f1416;
  --color-surface: #161d20;
  --color-surface-2: #1b2428;
  --color-line: #2a3639;
  --color-ink: #e8efed;
  --color-muted: #8b9d9a;
  --color-accent: #35d6c6;
  --color-danger: #e07a72;
  --color-warn: #d9a441;
  --color-ok: #4fbf9a;
  --radius-panel: 12px;
  --radius-btn: 8px;
  --radius-chip: 4px;
}

@layer base {
  :root { color-scheme: dark; }
  html, body, #app { min-height: 100%; }
  html, body { overflow-x: hidden; }
  body {
    margin: 0;
    background: var(--color-ground);
    color: var(--color-ink);
    font-family: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }
  button { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: 0.5; }
  ::selection { background: rgb(53 214 198 / 0.28); color: #fff; }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-thumb { background: var(--color-line); border-radius: 9999px; }
  ::-webkit-scrollbar-track { background: transparent; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
}
</style>
