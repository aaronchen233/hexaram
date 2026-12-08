import { similarity } from '@/lib/data'
import type { AugmentInfo, OcrCard, OcrResult, OcrWord } from '@/types'

/**
 * Tesseract 在部分截图里会把“嗡”读成字形相近的“喻”（实测“嗡嗡怪兽”→“喻喻怪兽”）。
 * 该字符串与“热舞怪兽”都只匹配后两个字，旧逻辑按目录顺序选中了错误项。
 */
const OCR_TEXT_ALIASES: Record<string, string> = {
  喻喻怪兽: '嗡嗡怪兽',
  喻嗡怪兽: '嗡嗡怪兽',
  嗡喻怪兽: '嗡嗡怪兽',
}

function normalizeOcrText(text: string): string {
  if (OCR_TEXT_ALIASES[text]) return OCR_TEXT_ALIASES[text]
  // 覆盖前两个字被分别误读/漏读的情况，但不影响其他“X X怪兽”类名称。
  return text.replace(/^[喻嗡]{2}怪兽$/, '嗡嗡怪兽')
}

let glyphCanvas: HTMLCanvasElement | null = null
const glyphMasks = new Map<string, Uint8Array>()

/** 把单字渲染成 48×48 二值图，用字形重叠度区分同分候选。 */
function glyphMask(ch: string): Uint8Array {
  const cached = glyphMasks.get(ch)
  if (cached) return cached
  if (!glyphCanvas) {
    glyphCanvas = document.createElement('canvas')
    glyphCanvas.width = 48
    glyphCanvas.height = 48
  }
  const ctx = glyphCanvas.getContext('2d')
  if (!ctx) return new Uint8Array(0)
  ctx.clearRect(0, 0, 48, 48)
  ctx.font = '40px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.fillText(ch, 24, 24)
  const pixels = ctx.getImageData(0, 0, 48, 48).data
  const mask = new Uint8Array(48 * 48)
  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] > 40 ? 1 : 0
  glyphMasks.set(ch, mask)
  return mask
}

function glyphCoverage(a: string, b: string): number {
  if (a === b) return 1
  const ma = glyphMask(a)
  const mb = glyphMask(b)
  if (!ma.length || !mb.length) return 0
  let inter = 0
  let ca = 0
  let cb = 0
  for (let i = 0; i < ma.length; i++) {
    if (ma[i]) ca++
    if (mb[i]) cb++
    if (ma[i] && mb[i]) inter++
  }
  return inter / Math.min(ca, cb)
}

/** 同名长度下，比较 OCR 文本与候选名中不同字的字形接近程度。 */
function visualAffinity(ocr: string, name: string): number {
  const len = Math.min(ocr.length, name.length)
  let sum = 0
  let count = 0
  for (let i = 0; i < len; i++) {
    if (ocr[i] !== name[i]) {
      sum += glyphCoverage(ocr[i], name[i])
      count++
    }
  }
  return count ? sum / count : 0
}

export interface LoadedImage {
  image: HTMLImageElement
  url: string
}

export function loadImageFromFile(file: Blob): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve({ image: img, url })
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

/** 从截图里定位三张海克斯卡牌（亮银色边框投影法，含抗光效干扰的加固）。 */
export function detectCards(img: HTMLImageElement): OcrCard[] {
  // 必须用原始像素尺寸，不能用 img.width/height —— 后者在图片被 CSS 缩放后
  // 返回的是显示尺寸（如 w-full 的 369px），会导致按缩略图坐标裁剪原图而全盘错位。
  const iw = img.naturalWidth
  const ih = img.naturalHeight
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1400 / (iw || 1400))
  const w = Math.round(iw * scale)
  const h = Math.round(ih * scale)
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')
  ctx.drawImage(img, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data

  // 亮且低饱和 = 卡牌银边框
  const colCount = new Float64Array(w)
  const isBright = (x: number, y: number) => {
    const i = (y * w + x) * 4
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    return mn > 130 && mx - mn < 90
  }
  for (let x = 0; x < w; x++) {
    let c = 0
    for (let y = 0; y < h; y += 2) if (isBright(x, y)) c++
    colCount[x] = c / (h / 2)
  }

  let maxCol = 0
  for (let x = 0; x < w; x++) if (colCount[x] > maxCol) maxCol = colCount[x]
  const thresh = Math.max(0.25, maxCol * 0.35)

  // 连续段
  const segs: Array<[number, number]> = []
  let start = -1
  for (let x = 0; x < w; x++) {
    if (colCount[x] > thresh) {
      if (start < 0) start = x
    } else if (start >= 0) {
      segs.push([start, x - 1])
      start = -1
    }
  }
  if (start >= 0) segs.push([start, w - 1])
  // 合并间隔小于 15px 的段
  const merged: Array<[number, number]> = []
  for (const s of segs) {
    const lastSeg = merged[merged.length - 1]
    if (lastSeg && s[0] - lastSeg[1] <= 15) lastSeg[1] = s[1]
    else merged.push([s[0], s[1]])
  }
  // 卡牌银边框有一定宽度（约图宽 2%~4%），而卡面内的光效/魔法阵/图标高亮
  // 也可能形成亮列，但通常很窄（仅 3~4px）。若把这些细亮列也当成"边"，
  // 相邻边配对就会把卡牌切成半张（曾实测第一张 401px、后两张仅 190px）。
  // 先按最小宽度过滤掉这类伪边缘。
  const minEdge = Math.max(6, w * 0.008)
  const edges = merged.filter((s) => s[1] - s[0] >= minEdge)

  // 相邻边配对成卡牌候选
  const cards: Array<[number, number]> = []
  for (let i = 0; i < edges.length - 1; i++) {
    const x0 = edges[i][0]
    const x1 = edges[i + 1][1]
    const cw = x1 - x0
    if (cw > 0.15 * w && cw < 0.5 * w) cards.push([x0, x1])
  }
  // 游戏里三张卡必然等宽且并排。若候选卡宽度差异过大，说明仍混入了伪边缘，
  // 此时只保留宽度最接近中位数的三个，避免置信度低的配对挤掉正确的卡。
  const picked: Array<[number, number]> = []
  if (cards.length >= 3) {
    const widths = cards.map((c) => c[1] - c[0]).sort((a, b) => a - b)
    const median = widths[Math.floor(widths.length / 2)]
    const reliable = cards.filter((c) => Math.abs(c[1] - c[0] - median) <= median * 0.25)
    for (const c of reliable) {
      if (picked.every((p) => c[0] > p[1] || c[1] < p[0])) picked.push(c)
      if (picked.length === 3) break
    }
  }

  let xranges: Array<[number, number]>
  if (picked.length === 3) {
    xranges = picked
  } else {
    // 回退：三等分
    const cw = w * 0.26
    const gap = w * 0.03
    const total = cw * 3 + gap * 2
    const x = (w - total) / 2
    xranges = [0, 1, 2].map((i) => {
      const x0 = Math.round(x + i * (cw + gap))
      return [x0, Math.round(x0 + cw)] as [number, number]
    })
  }

  // 上下边（行投影）：三张卡在游戏中必然等高对齐，若各算各的，某张卡的边框
  // 被背景/光效遮挡就会算出"半张卡"，导致名字行偏移出取样窗口。这里对三张卡的
  // 行投影取逐行最大值，一张卡缺失的边框可由另外两张补齐，得到统一的 y0/y1。
  const rowCount = Math.ceil(h / 2)
  const rowMax = new Float64Array(rowCount)
  for (const [x0, x1] of xranges) {
    for (let y = 0; y < h; y += 2) {
      let c = 0
      for (let x = x0; x <= x1; x += 2) if (isBright(x, y)) c++
      const ratio = c / ((x1 - x0) / 2)
      const idx = Math.floor(y / 2)
      if (ratio > rowMax[idx]) rowMax[idx] = ratio
    }
  }
  let maxRow = 0
  for (const v of rowMax) if (v > maxRow) maxRow = v
  const rthresh = Math.max(0.25, maxRow * 0.35)
  let y0 = 0
  let y1 = rowCount - 1
  for (let i = 0; i < rowCount; i++) {
    if (rowMax[i] > rthresh) { y0 = i * 2; break }
  }
  for (let i = rowCount - 1; i >= 0; i--) {
    if (rowMax[i] > rthresh) { y1 = i * 2; break }
  }
  // 合理性校验：卡牌高度通常占图高 70% 以上；若明显偏小说明投影不可靠，
  // 退回用整图高度，至少保证名字行落在取样窗口内。
  if (y1 - y0 < 0.6 * h) { y0 = 0; y1 = h - 1 }

  return xranges.map(([x0, x1]) => ({
    x0: Math.round(x0 / scale),
    y0: Math.round(y0 / scale),
    x1: Math.round(x1 / scale),
    y1: Math.round(y1 / scale),
  }))
}

let workerPromise: Promise<TesseractWorker> | null = null

async function getWorker(onProgress?: (msg: string) => void): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      if (typeof window.Tesseract?.createWorker !== 'function') {
        throw new Error('ocr-lib-missing')
      }
      onProgress?.('正在加载本地 OCR 引擎…')
      return window.Tesseract.createWorker('chi_sim', 1, {
        workerPath: '/tess/worker.min.js',
        // 直接指定非 SIMD 核心，避免部分 CPU 在 SIMD 版本上报 missing function。
        corePath: '/tess/tesseract-core-lstm.wasm.js',
        langPath: '/tessdata',
        cacheMethod: 'none',
        gzip: false,
      })
    })()
    workerPromise.catch(() => { workerPromise = null })
  }
  return workerPromise
}

/** 首屏数据加载完成后预热 OCR 引擎，让首次粘贴识别无需等待 wasm 下载。 */
export function preloadOcr(): void {
  void getWorker().catch(() => {
    // 预热失败不影响后续粘贴时按需重试
  })
}

/** TSV 词级结果：整图 OCR 会把三张卡名字连成一行，必须按词坐标分卡。 */
function parseWords(tsv: unknown): OcrWord[] {
  const words: OcrWord[] = []
  if (typeof tsv !== 'string') return words
  for (const row of tsv.split('\n').slice(1)) {
    const c = row.split('\t')
    if (c.length < 12 || c[0] !== '5') continue
    const text = c[11].replace(/\s+/g, '')
    if (!text) continue
    const x = Number.parseInt(c[6], 10)
    const y = Number.parseInt(c[7], 10)
    const w = Number.parseInt(c[8], 10)
    const h = Number.parseInt(c[9], 10)
    if ([x, y, w, h].some((n) => !Number.isFinite(n))) continue
    words.push({ text, x, y, w, h })
  }
  return words
}

function groupIntoLines(words: OcrWord[]): Array<{ text: string; y: number }> {
  const sorted = [...words].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: OcrWord[][] = []
  let cur: OcrWord[] = []
  for (const w of sorted) {
    if (!cur.length || Math.abs(w.y + w.h / 2 - (cur[0].y + cur[0].h / 2)) < 14) {
      cur.push(w)
    } else {
      lines.push(cur)
      cur = [w]
    }
  }
  if (cur.length) lines.push(cur)

  return lines.map((gw) => {
    const ordered = [...gw].sort((a, b) => a.x - b.x)
    return {
      text: ordered.map((w) => w.text).join(''),
      y: gw.reduce((s, w) => s + w.y + w.h / 2, 0) / gw.length,
    }
  })
}

function bestMatch(text: string, catalog: AugmentInfo[]): { aug: AugmentInfo | null; score: number } {
  const normalized = normalizeOcrText(text)
  if (!normalized) return { aug: null, score: 0 }

  const scored = catalog
    .map((aug) => ({ aug, score: similarity(normalized, aug.name) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
  if (!scored.length) return { aug: null, score: 0 }

  const top = scored[0]
  if (top.score < 0.45) return { aug: top.aug, score: top.score }

  // 精确命中优先，不进入字形判决。否则「小蜜蜂」与「弹跳蜜蜂」同分时，
  // 字形判决会因为「小/蜜」比「缺失的感叹号」更接近而错选。
  const exact = scored.filter((item) => item.score >= 0.999)
  if (exact.length) {
    // 存在仅靠感叹号区分的同名条目（如「罪恶快感」/「罪恶快感！」）时，
    // 用 OCR 原始行里是否读到感叹号来选中对应变体。
    const hasBang = /[!！]/.test(text)
    const preferred = exact.find((item) => /[!！]/.test(item.aug.name) === hasBang)
    return { aug: (preferred ?? exact[0]).aug, score: 1 }
  }

  // 多个候选同分时不再依赖目录顺序：优先选择字形最接近 OCR 结果的那个。
  // 例：“喻喻怪兽”与“嗡嗡怪兽”“热舞怪兽”相似度都是 0.5，
  // 但“喻”与“嗡”的字形重合度明显高于“热/舞”。
  const ties = scored.filter((item) => top.score - item.score <= 0.01).slice(0, 16)
  let best = top
  let bestAffinity = -1
  for (const item of ties) {
    const affinity = visualAffinity(normalized, item.aug.name)
    if (affinity > bestAffinity) {
      bestAffinity = affinity
      best = item
    }
  }
  return { aug: best.aug, score: best.score }
}

// 整图 TSV 按卡牌区域取最佳行匹配
function bestFromWords(words: OcrWord[], card: OcrCard, catalog: AugmentInfo[]): OcrResult & { cardIndex: number } {
  const cardH = card.y1 - card.y0 || 1
  // 保留标点词框：「罪恶快感」和「罪恶快感！」是两个不同条目，
  // 感叹号虽不参与相似度，但必须留着才能区分这两个同名变体。
  const cardWords = words.filter((w) => {
    const cx = w.x + w.w / 2
    return cx >= card.x0 - 6 && cx <= card.x1 + 6
  })
  const lines = groupIntoLines(cardWords)

  let best: AugmentInfo | null = null
  let bestScore = 0
  let raw = ''
  for (const line of lines) {
    if (!/[\u4e00-\u9fff]/.test(line.text)) continue
    const match = bestMatch(line.text, catalog)
    const ry = (line.y - card.y0) / cardH
    const adjusted = match.score - (ry > 0.62 ? 0.12 : 0)
    if (adjusted > bestScore) {
      bestScore = adjusted
      best = match.aug
      raw = line.text
    }
  }
  return { cardIndex: 0, augment: best, rawText: raw, score: bestScore }
}

// 兜底：整图 OCR 有时会把某张卡的名字误读成数字/符号（实测把"你摸不到"读成"3"，
// 因只保留中文词而被整行丢弃）。对低分卡单独裁出名字带并放大 3 倍重识别，
// 字号变大后识别率显著提升。名字带取卡牌高度 28%~55%（名字与稀有度标签所在区间）。
async function recognizeBand(
  worker: TesseractWorker,
  img: HTMLImageElement,
  card: OcrCard,
  catalog: AugmentInfo[],
): Promise<{ augment: AugmentInfo | null; rawText: string; score: number }> {
  const cw = card.x1 - card.x0
  const cardH = card.y1 - card.y0
  const bandY0 = Math.max(0, Math.round(card.y0 + cardH * 0.28))
  const bandY1 = Math.min(img.naturalHeight, Math.round(card.y0 + cardH * 0.55))
  if (cw <= 0 || bandY1 <= bandY0) return { augment: null, rawText: '', score: 0 }

  const canvas = document.createElement('canvas')
  const scale = 3
  canvas.width = Math.round(cw * scale)
  canvas.height = Math.round((bandY1 - bandY0) * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return { augment: null, rawText: '', score: 0 }
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(img, card.x0, bandY0, cw, bandY1 - bandY0, 0, 0, canvas.width, canvas.height)

  const { data } = await worker.recognize(canvas, {}, { blocks: true, tsv: true })
  const words = parseWords(data?.tsv)
  let best: AugmentInfo | null = null
  let bestScore = 0
  let raw = ''
  for (const line of groupIntoLines(words)) {
    const match = bestMatch(line.text, catalog)
    if (match.score > bestScore) {
      bestScore = match.score
      best = match.aug
      raw = line.text
    }
  }
  return { augment: best, rawText: raw, score: bestScore }
}

export async function recognizeAugments(
  img: HTMLImageElement,
  cards: OcrCard[],
  catalog: AugmentInfo[],
  onProgress?: (msg: string) => void,
): Promise<OcrResult[]> {
  const worker = await getWorker(onProgress)
  onProgress?.('正在识别文字…')
  const { data } = await worker.recognize(img, {}, { blocks: true, tsv: true })
  const words = parseWords(data?.tsv)

  const results = cards.map((card, i) => {
    const r = bestFromWords(words, card, catalog)
    return { ...r, cardIndex: i, augment: r.score >= 0.5 ? r.augment : null }
  })

  // 整图打分不足的卡逐张复核，只重识别失败的卡，通常 1~2 张，额外耗时可控
  for (let i = 0; i < results.length; i++) {
    if (results[i].score >= 0.5) continue
    onProgress?.('正在复核未识别的卡牌…')
    try {
      const retry = await recognizeBand(worker, img, cards[i], catalog)
      if (retry.score > results[i].score) {
        results[i] = {
          ...results[i],
          augment: retry.score >= 0.5 ? retry.augment : null,
          rawText: retry.rawText,
          score: retry.score,
        }
      }
    } catch {
      // 复核失败保留整图结果，不影响其余卡
    }
  }

  return results
}

export function ocrErrorMessage(err: unknown, protocol: string): string {
  const message = err instanceof Error ? err.message : String(err)
  if (protocol === 'file:') {
    return '截图识别需要本地服务：请双击「启动网站.vbs」，在新打开的页面中识别。'
  }
  if (message === 'ocr-lib-missing') {
    return 'OCR 组件未加载，请确认通过「启动网站.vbs」启动本地服务。'
  }
  return '识别失败，请重试或手动选择。'
}
