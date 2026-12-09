// 批量爬取 aramgg.com 全部英雄的 ARAM 海克斯数据
import path from 'node:path'
import fs from 'node:fs'
import * as cheerio from 'cheerio'
import { TOOLS, RAW, fetchCached, fetchJson, mapLimit, readJson, writeJson, pct } from './common.mjs'

const BASE = 'https://aramgg.com'

function parseStatsLine(text) {
  const out = {}
  if (!text) return out
  // 源站 2026-12 改版：旧版是“胜率: 52.3% 选取率: 15.3%”，
  // 新版是分栏的“胜率 55.4% 选取率 93.3%”（无冒号），两种都要兼容。
  let m = text.match(/选取率[:：]?\s*([\d.]+%)/)
  if (m) out.pickRate = pct(m[1])
  m = text.match(/胜率[:：]?\s*([\d.]+%)/)
  if (m) out.winRate = pct(m[1])
  m = text.match(/场次[:：]\s*([\d,]+)/)
  if (m) out.games = parseInt(m[1].replace(/,/g, ''), 10)
  return out
}

/** 从 h2 向上找最近的 section（等价于 Python 的 parent 循环） */
function findSection($, keyword) {
  let found = null
  $('h2').each((_, el) => {
    if (found) return
    if (!$(el).text().includes(keyword)) return
    let p = $(el)
    for (let i = 0; i < 6 && p.length; i++) {
      p = p.parent()
      if (!p.length) break
      if (p.is('section')) { found = p; return }
    }
  })
  return found
}

function parseBuildPanel($, panel, tags, winRate) {
  const build = { tags, winRate, core: [], situational: [], starters: [] }
  $(panel).find('h3').each((_, h3) => {
    const t = $(h3).text().trim()
    const container = $(h3).next('div')
    if (!container.length) return
    if (t.includes('核心装备')) {
      container.find('div').filter((_, el) => $(el).hasClass('rounded-lg')).each((_, row) => {
        const items = $(row).find('img').map((_, im) => ({ name: $(im).attr('alt'), icon: $(im).attr('src') })).get()
        const stats = parseStatsLine($(row).text().replace(/\s+/g, ' ').trim())
        if (items.length) build.core.push({ items, ...stats })
      })
    } else if (t.includes('情境装备')) {
      container.find('img').each((_, im) => {
        // 新版 alt 会把统计文字也塞进去（“荆棘之甲 · 胜率 45.6% · 选取率 17.5%”），
        // 名称只取分隔符前的部分，否则图上 title 会变成一长串。
        const name = String($(im).attr('alt') || '').split(/\s*·\s*/)[0].trim()
        build.situational.push({ name, icon: $(im).attr('src') })
      })
    } else if (t.includes('出门装')) {
      container.find('div').filter((_, el) => $(el).hasClass('rounded-lg')).each((_, row) => {
        const items = $(row).find('img').map((_, im) => ({ name: $(im).attr('alt'), icon: $(im).attr('src') })).get()
        if (items.length) build.starters.push({ items })
      })
    }
  })
  return build
}

async function parseChampion(cid, name) {
  const htmlPath = path.join(RAW, `champ_${cid}.html`)
  let html
  try {
    html = await fetchCached(`${BASE}/zh-CN/champion-stats/${cid}`, htmlPath)
  } catch {
    if (!fs.existsSync(htmlPath)) throw new Error(`${cid} 页面抓取失败且无缓存`)
    console.log(`  [warn] ${cid} 页面抓取失败，使用缓存`)
    html = fs.readFileSync(htmlPath, 'utf8')
  }
  const $ = cheerio.load(html)

  const data = { id: cid, name, icon: `https://cdn.dtodo.cn/hextech/champion-icons/${cid}.png` }

  // ---- 版本结论 / tier ----
  const sm = html.match(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/)
  if (sm) {
    try {
      const sj = JSON.parse(sm[1])
      const st = sj.stats || {}
      data.tier = st.tier
      data.winRate = st.winRate ? Math.round(parseFloat(st.winRate) * 100 * 100) / 100 : null
      data.pickRate = st.pickRate ? Math.round(parseFloat(st.pickRate) * 100 * 100) / 100 : null
      data.version = st.version
      data.rank = sj.rank?.current ? parseInt(sj.rank.current, 10) : null
    } catch { /* ignore */ }
  }

  // ---- 海克斯完整排行 ----
  const detPath = path.join(RAW, `detail_${cid}.json`)
  let det
  try {
    det = await fetchJson(`${BASE}/data/champion-details/${cid}.json`, detPath)
  } catch {
    if (!fs.existsSync(detPath)) throw new Error(`${cid} 详情抓取失败且无缓存`)
    console.log(`  [warn] ${cid} 详情接口抓取失败，使用缓存`)
    det = JSON.parse(fs.readFileSync(detPath, 'utf8'))
  }
  const augments = []
  try {
    const inner = JSON.parse(det.championAugments[0][1])
    for (const [aid, a] of Object.entries(inner.augments)) {
      try {
        augments.push({
          id: parseInt(aid, 10),
          tier: a.tier != null ? parseInt(a.tier, 10) : null,
          rank: a.rank != null ? parseInt(a.rank, 10) : null,
          winRate: a.win_rate != null ? Math.round(parseFloat(a.win_rate) * 100 * 100) / 100 : null,
          pickRate: a.pick_rate != null ? Math.round(parseFloat(a.pick_rate) * 100 * 100) / 100 : null,
          games: a.num_games != null ? parseInt(a.num_games, 10) : null,
        })
      } catch (e) {
        console.log(`  [warn] ${cid} augment ${aid} skip: ${e.message}`)
      }
    }
    augments.sort((x, y) => (x.rank == null ? 1 : 0) - (y.rank == null ? 1 : 0) || (x.rank ?? 0) - (y.rank ?? 0))
  } catch (e) {
    console.log(`  [warn] ${cid} augments parse fail: ${e.message}`)
  }
  data.augments = augments

  // ---- 推荐海克斯组合 TOP5 ----
  const combos = []
  const secCombos = findSection($, '推荐海克斯组合')
  if (secCombos) {
    $(secCombos).find('tr').slice(1).each((_, tr) => {
      const tds = $(tr).find('td')
      if (tds.length < 4) return
      const ids = []
      const names = []
      $(tds[1]).find('a').each((_, a) => {
        const mm = ($(a).attr('href') || '').match(/\/augments\/(\d+)/)
        if (mm) { ids.push(parseInt(mm[1], 10)); names.push($(a).text().trim()) }
      })
      try {
        combos.push({
          ids, names,
          winRate: pct($(tds[2]).text()),
          games: parseInt($(tds[3]).text().trim().replace(/,/g, ''), 10),
        })
      } catch { /* ignore */ }
    })
  }
  data.combos = combos

  // ---- 召唤师技能 ----
  const spells = []
  const secSpells = findSection($, '召唤师技能')
  if (secSpells) {
    $(secSpells).find('article').each((_, art) => {
      const imgs = $(art).find('img')
      const names2 = imgs.map((_, i) => $(i).attr('alt')).get().filter(Boolean)
      const icons = imgs.map((_, i) => $(i).attr('src')).get().filter(Boolean)
      const stats = parseStatsLine($(art).text().replace(/\s+/g, ' ').trim())
      if (names2.length) spells.push({ spells: names2, icons, ...stats })
    })
  }
  data.summonerSpells = spells

  // ---- 技能加点 ----
  const skills = []
  const secSkills = findSection($, '技能加点')
  if (secSkills) {
    $(secSkills).find('article').each((_, art) => {
      const strong = $(art).find('strong.text-sm').first()
      const order = strong.length ? strong.text().trim() : ''
      const stats = parseStatsLine($(art).text().replace(/\s+/g, ' ').trim())
      if (order) skills.push({ order, ...stats })
    })
  }
  data.skillOrders = skills

  // ---- 装备配置（按流派分标签）----
  const builds = []
  const secBuilds = findSection($, '装备配置')
  if (secBuilds) {
    let panelsFound = false
    for (let i = 0; i < 12; i++) {
      const tab = $(secBuilds).find(`#build-tab-${i}`)
      const panel = $(secBuilds).find(`#build-panel-${i}`)
      if (!tab.length || !panel.length) break
      panelsFound = true
      const tags = tab.find('span.rounded').map((_, s) => $(s).text().trim()).get()
      const wrSpan = tab.find('span.text-xs').first()
      builds.push(parseBuildPanel($, panel, tags, wrSpan.length ? pct(wrSpan.text()) : null))
    }
    if (!panelsFound) {
      const header = $(secBuilds).find('header').first()
      const scope = header.length ? header : $(secBuilds)
      let tags = scope.find('[data-slot="badge"]').map((_, b) => $(b).text().trim()).get()
      tags = tags.filter((t) => t && !/^#?\d+$/.test(t))
      builds.push(parseBuildPanel($, secBuilds, tags, null))
    }
  }
  data.builds = builds
  return data
}

async function main() {
  const links = readJson(path.join(TOOLS, 'champ_links.json'))
  const seen = new Set()
  const champs = []
  for (const l of links) {
    const m = (l.href || '').match(/\/champion-stats\/(\d+)/)
    if (!m) continue
    const cid = m[1]
    if (seen.has(cid)) continue
    seen.add(cid)
    champs.push([cid, String(l.name).trim()])
  }
  console.log(`共 ${champs.length} 个英雄`)

  const fails = []
  let done = 0
  const results = await mapLimit(champs, 8, async ([cid, name]) => {
    try {
      return await parseChampion(cid, name)
    } catch (e) {
      fails.push(`${cid} ${name}: ${e.message}`)
      return null
    } finally {
      done++
      if (done % 20 === 0) console.log(`进度 ${done}/${champs.length}`)
    }
  })
  const ok = results.filter(Boolean)
  ok.sort((a, b) => (a.rank || 9999) - (b.rank || 9999))
  writeJson(path.join(TOOLS, 'champions.json'), ok, 1)
  console.log(`完成 ${ok.length} 个, 失败 ${fails.length}`)
  for (const f of fails) console.log('FAIL', f)
}

main().catch((e) => { console.error(e); process.exit(1) })
