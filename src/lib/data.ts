import type {
  AugmentInfo,
  AugmentMap,
  Champion,
  SearchOption,
} from '@/types'

export const RARITY_COLOR: Record<number, string> = {
  0: '#b8c4d0',
  1: '#f0b232',
  2: '#c76bff',
}

export const TIER_COLOR: Record<string, string> = {
  '1': '#f0b232',
  '2': '#b8c4d0',
  '3': '#7dd3a8',
  '4': '#8ab4f8',
  '5': '#9aa0a6',
}

export function pct(value: number | null | undefined): string {
  return value == null ? '—' : `${Number(value).toFixed(2)}%`
}

export function byWinRate<T extends { winRate?: number }>(arr: T[]): T[] {
  return [...arr].sort((a, b) => (b.winRate ?? -1) - (a.winRate ?? -1))
}

export function byPickRate<T extends { pickRate?: number }>(arr: T[]): T[] {
  return [...arr].sort((a, b) => (b.pickRate ?? -1) - (a.pickRate ?? -1))
}

export function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase().replace(/\s+/g, '')
  const t = target.toLowerCase().replace(/\s+/g, '')
  if (!q) return 0
  if (t === q) return 1000
  if (t.startsWith(q)) return 800 + (q.length / t.length) * 100
  const idx = t.indexOf(q)
  if (idx >= 0) return 600 + (q.length / t.length) * 100 - idx

  let qi = 0
  let gaps = 0
  let last = -1
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      if (last >= 0) gaps += ti - last - 1
      last = ti
      qi++
    }
  }
  return qi === q.length ? 200 + q.length * 10 - gaps : 0
}

export function fuzzyFilter<T>(
  query: string,
  items: T[],
  getText: (item: T) => string,
  limit = 24,
): T[] {
  if (!query.trim()) return items.slice(0, limit)
  return items
    .map((item) => ({ item, score: fuzzyScore(query, getText(item)) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item)
}

/** 参考项目使用的规范化编辑距离相似度，OCR 识别依赖此函数。 */
export function similarity(a: string, b: string): number {
  // 语气符号不参与比对：官方名里有「小蜜蜂!!!」「属性！」这类写法，
  // OCR 又常把全角/半角感叹号读丢。不剥离会让「小蜜蜂」同时和
  // 「小蜜蜂!!!」「弹跳蜜蜂」打成 0.5 分，导致误匹配。
  const s = a.replace(/[\s:：;；.。·、\[\]【】!！?？]/g, '')
  const t = b.replace(/[\s:：;；.。·、\[\]【】!！?？]/g, '')
  const la = s.length
  const lb = t.length
  if (!la || !lb) return 0
  if (s === t) return 1

  let prev = Array.from({ length: lb + 1 }, (_, j) => j)
  for (let i = 1; i <= la; i++) {
    const cur = [i]
    for (let j = 1; j <= lb; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1),
      )
    }
    prev = cur
  }
  return 1 - prev[lb] / Math.max(la, lb)
}

export function placeholderSrc(color = '#7c7f8a'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect width="48" height="48" rx="8" fill="#1b1b26"/><path d="M24 5 40 14v20L24 43 8 34V14Z" fill="none" stroke="${color}" stroke-width="2.5"/><text x="24" y="31" font-size="20" text-anchor="middle" fill="${color}" font-family="sans-serif">?</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** 图片加载失败时只替换一次为占位图，避免 error 事件循环。 */
export function handleImgError(event: Event, color?: string): void {
  const img = event.target as HTMLImageElement
  img.onerror = null
  img.src = placeholderSrc(color)
}

export function augmentIcon(id: string | number): string {
  return `/icons/augments/${id}.png`
}

export function toChampionOptions(champions: Champion[]): SearchOption[] {
  return champions.map((c) => ({
    id: c.id,
    label: c.name,
    icon: c.icon,
    badge: c.tier ? `T${c.tier}` : undefined,
    badgeColor: TIER_COLOR[c.tier || ''] || '#aaa',
  }))
}

export function toAugmentOption(aug: AugmentInfo): SearchOption {
  return {
    id: aug.id,
    label: aug.name,
    icon: augmentIcon(aug.id),
    badge: aug.rarityName,
    badgeColor: RARITY_COLOR[aug.rarity],
    augment: aug,
  }
}

export function toAugmentOptions(augMap: AugmentMap): SearchOption[] {
  return Object.values(augMap).map(toAugmentOption)
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`加载 ${url} 失败（HTTP ${res.status}）`)
  return res.json() as Promise<T>
}

export function formatUpdatedAt(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date).replace(/\//g, '-')
}

export async function loadSiteData(cacheBust = 0): Promise<{
  champions: Champion[]
  augMap: AugmentMap
  updatedAt: string | null
}> {
  const suffix = cacheBust ? `?t=${cacheBust}` : ''
  const [champions, augMap, meta] = await Promise.all([
    fetchJson<Champion[]>(`/data/champions.json${suffix}`),
    fetchJson<AugmentMap>(`/data/augments.json${suffix}`),
    fetchJson<{ updatedAt?: string }>(`/data/meta.json${suffix || `?t=${Date.now()}`}`).catch(() => null),
  ])
  return { champions, augMap, updatedAt: meta?.updatedAt ?? null }
}
