// 整理网站数据：海克斯图鉴、英雄数据精简、下载缺失的海克斯图标
import path from 'node:path'
import fs from 'node:fs'
import {
  TOOLS, ROOT, PUB_DATA, ICON_DIR, fetchBuffer, mapLimit,
  readJson, writeJson, cleanText,
} from './common.mjs'

const CDN = 'https://cdn.dtodo.cn/hextech/augment-icons/'

async function main() {
  fs.mkdirSync(PUB_DATA, { recursive: true })
  fs.mkdirSync(ICON_DIR, { recursive: true })

  // ---------- 海克斯图鉴 ----------
  const catalogRaw = readJson(path.join(TOOLS, 'augments.json'))
  const RARITY = { 0: '白银', 1: '黄金', 2: '棱彩' }
  const catalog = {}
  for (const [aid, a] of Object.entries(catalogRaw)) {
    if (!a.enabled) continue
    catalog[Number(aid)] = {
      id: Number(aid),
      name: a.displayName,
      rarity: a.rarity,
      rarityName: RARITY[a.rarity] || '',
      icon: CDN + a.iconSmall,
      iconLarge: CDN + a.iconLarge,
      desc: cleanText(a.description || a.tooltip || ''),
    }
  }
  console.log('图鉴:', Object.keys(catalog).length)

  // ---------- 英雄数据 ----------
  // ARAMGG 2026-12 改版后装备区只有单件统计，三件套组合改用 ARAMKit 的多流派数据。
  const champs = readJson(path.join(TOOLS, 'champions.json'))
  const arkBuilds = fs.existsSync(path.join(TOOLS, 'ark_builds.json'))
    ? readJson(path.join(TOOLS, 'ark_builds.json')) : {}
  let arkUsed = 0
  let multiBuildChamps = 0
  const outChamps = champs.map((c) => {
    const ark = arkBuilds[String(c.id)]
    // 保留 ARAMGG 的情境装备（ARAMKit 单件榜混有金铲铲等噪声）。
    const sourceBuild = c.builds?.[0] || { tags: [], core: [], situational: [], starters: [] }
    const situational = sourceBuild.situational?.length ? sourceBuild.situational : (ark?.situational || [])
    let builds
    if (ark?.archetypes?.length) {
      arkUsed++
      // 每个流派一个出装方案：tag 用流派名，前端 BuildList 自动生成切换标签。
      builds = ark.archetypes.map((a) => ({
        tags: [a.name],
        winRate: a.winRate,
        pickRate: a.pickRate,
        core: a.core,
        starters: a.starters,
        situational,
      }))
      if (builds.length > 1) multiBuildChamps++
    } else {
      builds = [{
        ...sourceBuild,
        tags: (sourceBuild.tags || []).filter((t) => !/^\d+\.\d+$/.test(t)),
        situational,
      }]
    }
    return {
      id: c.id, name: c.name, icon: c.icon,
      tier: c.tier, winRate: c.winRate, pickRate: c.pickRate, rank: c.rank, version: c.version,
      augments: c.augments, combos: c.combos, summonerSpells: c.summonerSpells,
      skillOrders: c.skillOrders,
      builds,
    }
  })
  console.log('ARAMKit 三件套覆盖英雄:', arkUsed, '多流派英雄:', multiBuildChamps)

  writeJson(path.join(PUB_DATA, 'champions.json'), outChamps)
  writeJson(path.join(PUB_DATA, 'augments.json'), catalog)
  console.log('champions.json:', Math.floor(fs.statSync(path.join(PUB_DATA, 'champions.json')).size / 1024), 'KB')

  // ---------- 下载缺失的海克斯图标 ----------
  const entries = Object.entries(catalog)
  const results = await mapLimit(entries, 8, async ([aid, a]) => {
    const p = path.join(ICON_DIR, `${aid}.png`)
    if (fs.existsSync(p)) return null
    try {
      let data
      try { data = await fetchBuffer(a.iconLarge) } catch { data = await fetchBuffer(a.icon) }
      fs.writeFileSync(p, data)
      return null
    } catch (e) {
      return `${aid}: ${e.message}`
    }
  })
  const fails = results.filter(Boolean)
  const removed = fails.filter((e) => /404/.test(e))
  const realFails = fails.filter((e) => !/404/.test(e))
  console.log('图标:', entries.length - fails.length, '个就绪')
  if (removed.length) console.log(`跳过 ${removed.length} 个已被游戏移除的旧海克斯（无图标，属正常）`)
  if (realFails.length) console.log('[警告] 以下海克斯图标获取失败:', realFails)
}

main().catch((e) => { console.error(e); process.exit(1) })
