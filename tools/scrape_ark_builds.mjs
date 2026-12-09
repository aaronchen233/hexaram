// 抓取 ARAMKit 英雄详情页的三件套出装，替代 ARAMGG 改版后的单件装备榜。
// 输出 tools/ark_builds.json：{ [riotId]: { core, situational, starters } }
import path from 'node:path'
import * as cheerio from 'cheerio'
import { TOOLS, RAW_SOURCES, fetchCached, writeJson, mapLimit, pct } from './common.mjs'

const BASE_ARK = 'https://aramkit.com'
const OFFLINE = process.argv.includes('--offline-cache')
const cached = (file) => path.join(RAW_SOURCES, file)

/** 英雄列表页：Riot ID -> ARAMKit slug */
function parseHeroSlugs(html) {
  const $ = cheerio.load(html)
  const out = {}
  $('a.table-row.champion-row').each((_, row) => {
    const href = $(row).attr('href') || ''
    const slug = href.match(/\/champions\/([^/]+)/)?.[1]
    const src = $(row).find('img.champion-icon').attr('src') || ''
    const rid = src.match(/\/champion\/(\d+)-/)?.[1]
    if (rid && slug) out[rid] = slug
  })
  return out
}

/** ARAMKit 装备图是 webp，优先换成项目已有的 dtodo png（同一 Riot item id）；
 *  少数 ARAMKit 特有装备在 dtodo 没有图标，回退到 ARAMKit 原图。 */
const FALLBACK_ICONS = {
  994403: 'https://data.aramkit.cn/assets/item/994403-0cf576782d54.webp',
  226668: 'https://data.aramkit.cn/assets/item/226668-78b0011277de.webp',
  223069: 'https://data.aramkit.cn/assets/item/223069-0e8bbb4249f7.webp',
  4004: 'https://data.aramkit.cn/assets/item/4004-bc539a404a1b.webp',
}
const itemIcon = (id) => FALLBACK_ICONS[id] || `https://cdn.dtodo.cn/hextech/item-icons/${id}.png`
const itemIdFromSrc = (src) => (String(src).match(/\/item\/(\d+)-/) || [])[1] || null

function parseBuilds(html) {
  const $ = cheerio.load(html)

  // 核心三件套：core-profile-list 内每行 3 个 icon-token + 胜率/选取率/收益率
  const core = []
  $('div.detail-list.core-profile-list div.detail-list-row.profile-row').each((_, row) => {
    const items = []
    $(row).find('img').each((_, im) => {
      const id = itemIdFromSrc($(im).attr('src') || '')
      const name = ($(im).attr('alt') || '').trim()
      if (id && name) items.push({ name, icon: itemIcon(id) })
    })
    if (!items.length) return
    const stats = {}
    $(row).find('span.row-stat').each((_, sp) => {
      const value = $(sp).find('strong').first().text().trim()
      const label = $(sp).find('small').first().text().trim()
      if (label === '胜率') stats.winRate = pct(value)
      else if (label === '选取率') stats.pickRate = pct(value)
    })
    core.push({ items, ...stats })
  })

  // 出门装：profile-related-list
  const starters = []
  $('div.detail-list.profile-related-list div.detail-list-row').each((_, row) => {
    const items = []
    $(row).find('img').each((_, im) => {
      const id = itemIdFromSrc($(im).attr('src') || '')
      const name = ($(im).attr('alt') || '').trim()
      if (id && name) items.push({ name, icon: itemIcon(id) })
    })
    if (items.length) starters.push({ items })
  })

  // 单件装备榜当作情境装备（取前 12 个）
  const situational = []
  $('#champion-single-item-list a.item-detail-row-link').slice(0, 12).each((_, a) => {
    const id = ($(a).attr('href') || '').match(/\/items\/(\d+)/)?.[1]
    const name = ($(a).attr('aria-label') || '').trim()
    if (id && name) situational.push({ name, icon: itemIcon(id) })
  })

  return { core, situational, starters }
}

async function main() {
  console.log('[1/3] 抓 ARAMKit 英雄列表 ...')
  const listHtml = await fetchCached(`${BASE_ARK}/en-US/champions`, cached('aramkit_champions.html'), { offline: OFFLINE })
  const slugs = parseHeroSlugs(listHtml)
  console.log(`      ${Object.keys(slugs).length} 个英雄`)

  console.log('[2/3] 抓英雄详情并解析三件套 ...')
  const out = {}
  let done = 0
  const entries = Object.entries(slugs)
  await mapLimit(entries, 6, async ([rid, slug]) => {
    try {
      const html = await fetchCached(`${BASE_ARK}/zh-CN/champions/${slug}`, cached(`ark_detail_${rid}.html`), { offline: OFFLINE })
      out[rid] = parseBuilds(html)
    } catch (e) {
      console.log(`  [warn] ${rid} ${slug}: ${e.message}`)
    } finally {
      done++
      if (done % 30 === 0) console.log(`      进度 ${done}/${entries.length}`)
    }
  })

  console.log('[3/3] 写出 tools/ark_builds.json ...')
  // 按选取率降序，和页面「按选取率排序」的副标题一致
  for (const v of Object.values(out)) {
    v.core.sort((a, b) => (b.pickRate ?? -1) - (a.pickRate ?? -1))
  }
  writeJson(path.join(TOOLS, 'ark_builds.json'), out, 1)
  const ok = Object.values(out).filter((x) => x.core.length)
  console.log(`      完成 ${ok.length}/${entries.length} 英雄，共 ${ok.reduce((s, x) => s + x.core.length, 0)} 套三件套`)
}

main().catch((e) => { console.error(e); process.exit(1) })
