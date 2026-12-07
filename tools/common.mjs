// 数据更新脚本公共工具：HTTP 抓取、并发池、JSON 读写
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const TOOLS = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.dirname(TOOLS)
export const PUB_DATA = path.join(ROOT, 'public', 'data')
export const ICON_DIR = path.join(ROOT, 'public', 'icons', 'augments')
export const RAW = path.join(TOOLS, 'raw')
export const RAW_SOURCES = path.join(TOOLS, 'raw_sources')

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** 带重试和超时的文本抓取 */
export async function fetchText(url, { retries = 3, timeout = 30000, headers = {} } = {}) {
  let last
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, ...headers },
        signal: AbortSignal.timeout(timeout),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (e) {
      last = e
      if (i < retries - 1) await sleep(1500 * (i + 1))
    }
  }
  throw last
}

/** 二进制抓取（图标下载） */
export async function fetchBuffer(url, { retries = 3, timeout = 30000 } = {}) {
  let last
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(timeout),
      })
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status })
      return Buffer.from(await res.arrayBuffer())
    } catch (e) {
      last = e
      if (i < retries - 1) await sleep(1500 * (i + 1))
    }
  }
  throw last
}

/** 带本地缓存的抓取；缓存命中直接返回，失败时回退缓存 */
export async function fetchCached(url, cachePath, { retries = 3, timeout = 30000, headers = {}, offline = false } = {}) {
  if (cachePath && fs.existsSync(cachePath)) {
    if (offline) return fs.readFileSync(cachePath, 'utf8')
  }
  let last
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8', ...headers },
        signal: AbortSignal.timeout(timeout),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const text = await res.text()
      if (cachePath) {
        fs.mkdirSync(path.dirname(cachePath), { recursive: true })
        fs.writeFileSync(cachePath, text, 'utf8')
      }
      return text
    } catch (e) {
      last = e
      if (i < retries - 1) await sleep(1500 * (i + 1))
    }
  }
  if (cachePath && fs.existsSync(cachePath)) {
    console.log(`  [warn] ${url} 抓取失败，使用缓存`)
    return fs.readFileSync(cachePath, 'utf8')
  }
  throw last
}

/** JSON 抓取（可缓存） */
export async function fetchJson(url, cachePath, opts = {}) {
  const text = await fetchCached(url, cachePath, opts)
  return JSON.parse(text)
}

/** 并发池：等价于 Python ThreadPoolExecutor.map，保序返回结果 */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let cursor = 0
  async function worker() {
    while (true) {
      const i = cursor++
      if (i >= items.length) return
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export function readJson(file, fallback) {
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback
    throw new Error(`文件不存在: ${file}`)
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

export function writeJson(file, obj, indent = 0) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(obj, null, indent || undefined), 'utf8')
}

export function readText(file) {
  return fs.readFileSync(file, 'utf8')
}

export function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text, 'utf8')
}

export function pct(s) {
  if (s === null || s === undefined || s === '') return null
  const m = String(s).match(/(\d+(?:\.\d+)?)\s*%/)
  return m ? parseFloat(m[1]) : null
}

export function num(s) {
  if (s === null || s === undefined || s === '') return null
  const m = String(s).replace(/\s/g, '').match(/([\d,]+)/)
  return m ? parseInt(m[1].replace(/,/g, ''), 10) : null
}

/** 清理文本：去游戏占位符、HTML 标签、动态行、多余空白 */
export function cleanText(text) {
  if (!text) return ''
  return String(text)
    .replace(/%i:[a-zA-Z]+%/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/任务进度[：:][^\n]*/g, '')
    .replace(/当前任务进度[^\s]*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
