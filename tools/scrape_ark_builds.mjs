// 抓取 ARAMKit 英雄详情 JSON 的多流派出装，替代 ARAMGG 改版后的单件装备榜。
// 数据源：https://data.aramkit.cn/data/<ver>/stats/all/champion-details/<riotId>.json
// 输出 tools/ark_builds.json：
//   { [riotId]: { archetypes: [{ key, name, winRate, pickRate, core, starters }], situational } }
// 每个 archetype 是一套独立流派（如卡尔玛的「功能」「AP」），每个 core 行是三件套。
import path from 'node:path'
import fs from 'node:fs'
import * as cheerio from 'cheerio'
import { TOOLS, RAW_SOURCES, fetchCached, fetchJson, writeJson, mapLimit } from './common.mjs'

const BASE_ARK = 'https://aramkit.com'
const DATA_BASE = 'https://data.aramkit.cn'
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
const toPct = (v) => (typeof v === 'number' ? +(v * 100).toFixed(2) : null)
const idsToItems = (arr, itemNames) => (arr || [])
  .map((x) => x?.id)
  .filter((id) => id && itemNames[String(id)])
  .map((id) => ({ name: itemNames[String(id)].name, icon: itemIcon(id) }))

/** 从 HTML 里的 Nuxt config 读出当前数据版本路径（数据路径与资源路径的版本号不同） */
function readDataPaths(html) {
  const m = html.match(/dataPath:"([^"]+)",resourcePath:"([^"]+)"/)
  if (!m) throw new Error('无法解析 ARAMKit 数据版本')
  return { dataPath: m[1], resourcePath: m[2] }
}

async function main() {
  console.log('[1/4] 抓 ARAMKit 数据版本与英雄列表 ...')
  const listHtml = await fetchCached(`${BASE_ARK}/en-US/champions`, cached('aramkit_champions.html'), { offline: OFFLINE })
  const { dataPath, resourcePath } = readDataPaths(listHtml)
  const slugs = parseHeroSlugs(listHtml)
  console.log(`      ${Object.keys(slugs).length} 个英雄，数据版本 ${dataPath}`)

  console.log('[2/4] 抓流派名与装备名映射 ...')
  const archetypeNames = await fetchJson(`${DATA_BASE}/${resourcePath}/zh-CN/resources/archetypes.json`, cached('ark_archetypes.json'), { offline: OFFLINE })
  const itemsRaw = await fetchJson(`${DATA_BASE}/${resourcePath}/zh-CN/resources/items.json`, cached('ark_items.json'), { offline: OFFLINE })
  const itemNames = {}
  for (const [id, item] of Object.entries(itemsRaw)) {
    if (item?.name) itemNames[id] = { name: item.name }
  }

  console.log('[3/4] 抓英雄详情并解析多流派三件套 ...')
  const out = {}
  let done = 0
  const entries = Object.entries(slugs)
  await mapLimit(entries, 6, async ([rid, slug]) => {
    try {
      const detail = await fetchJson(
        `${DATA_BASE}/${dataPath}/stats/all/champion-details/${rid}.json`,
        cached(`ark_detail_${dataPath.split('/')[1]}_${rid}.json`),
        { offline: OFFLINE },
      )
      // ARAMKit 页面展示的是 unfiltered 流派（如努努「坦克 + AP」）；
      // filtered 是站点内部再过滤后的子集，会丢掉坦克等流派，不要用它。
      const archetypes = (detail.builds?.unfiltered?.archetypes || detail.builds?.filtered?.archetypes || [])
        .filter((a) => a?.profiles?.length)
        .map((a) => {
          const core = a.profiles.map((p) => ({
            items: idsToItems(p.itemSet, itemNames),
            winRate: toPct(p.winRate),
            pickRate: toPct(p.pickRate),
          })).filter((r) => r.items.length === 3)
          // 出门装：取第一套 profile 的第一个 route 的 starters（避免混入其他流派）
          const firstRoute = a.profiles[0]?.routes?.[0]
          const starters = (firstRoute?.starters || []).map((s) => ({
            items: idsToItems((s.items || []).map((x) => x?.id).map((id) => ({ id })), itemNames),
          })).filter((r) => r.items.length)
          return {
            key: a.key,
            name: archetypeNames[a.key]?.name || a.key,
            winRate: toPct(a.winRate),
            pickRate: toPct(a.pickRate),
            core,
            starters,
          }
        })
        .filter((a) => a.core.length)

      // 情境装备：从详情里取后排装备的 top 12（无流派区分，全英雄共用）
      const situational = []
      const seen = new Set()
      const laterItems = (detail.builds?.unfiltered?.archetypes || detail.builds?.filtered?.archetypes || []).flatMap((a) =>
        (a.profiles || []).flatMap((p) => (p.routes || []).flatMap((r) => (r.laterItems || []).map((x) => x?.item?.id))),
      ) || []
      for (const id of laterItems) {
        if (situational.length >= 12) break
        if (!id || seen.has(id) || !itemNames[String(id)]) continue
        seen.add(id)
        situational.push({ name: itemNames[String(id)].name, icon: itemIcon(id) })
      }

      if (archetypes.length) out[rid] = { archetypes, situational }
    } catch (e) {
      console.log(`  [warn] ${rid} ${slug}: ${e.message}`)
    } finally {
      done++
      if (done % 30 === 0) console.log(`      进度 ${done}/${entries.length}`)
    }
  })

  console.log('[4/4] 写出 tools/ark_builds.json ...')
  for (const v of Object.values(out)) {
    for (const a of v.archetypes) a.core.sort((x, y) => (y.pickRate ?? -1) - (x.pickRate ?? -1))
  }
  writeJson(path.join(TOOLS, 'ark_builds.json'), out, 1)
  const ok = Object.values(out)
  const totalBuilds = ok.reduce((s, x) => s + x.archetypes.length, 0)
  const totalCore = ok.reduce((s, x) => s + x.archetypes.reduce((t, a) => t + a.core.length, 0), 0)
  const multi = ok.filter((x) => x.archetypes.length > 1).length
  console.log(`      完成 ${ok.length}/${entries.length} 英雄，${totalBuilds} 套流派，${totalCore} 套三件套，${multi} 个英雄有多流派`)
}

main().catch((e) => { console.error(e); process.exit(1) })
