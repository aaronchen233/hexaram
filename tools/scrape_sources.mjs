// 多数据源交叉验证爬虫（Hexdata / ARAMKit），输出 crossref.json
import path from 'node:path'
import fs from 'node:fs'
import * as cheerio from 'cheerio'
import {
  TOOLS, PUB_DATA, RAW_SOURCES, fetchCached, readJson, writeJson, pct,
} from './common.mjs'

const BASE_HEXDATA = 'https://hexdata.com.cn'
const BASE_ARK = 'https://aramkit.com'
const OFFLINE = process.argv.includes('--offline-cache')

function cached(file) { return path.join(RAW_SOURCES, file) }

// ---------------------------------------------------------------- Hexdata
function parseHexdataHeroes(html) {
  const $ = cheerio.load(html)
  const out = {}
  $('tr').each((_, tr) => {
    const a = $(tr).find('a').filter((_, el) => /\/hero\/\d+-/.test($(el).attr('href') || '')).first()
    if (!a.length) return
    const rid = (a.attr('href') || '').match(/\/hero\/(\d+)-/)?.[1]
    const tds = $(tr).find('td')
    if (!rid || tds.length < 2) return
    const name = $(tds[0]).text().replace(/\s+/g, ' ').trim()
    const stat = $(tds[1]).text().replace(/\s+/g, ' ').trim()
    out[rid] = {
      name,
      winRate: pct(stat),
      games: stat.includes('样本') ? parseInt((stat.split('样本').pop() || '').replace(/[^\d]/g, ''), 10) || null : null,
    }
  })
  return out
}

function parseHexdataAugments(html) {
  const $ = cheerio.load(html)
  const out = {}
  $('tr').each((_, tr) => {
    const a = $(tr).find('a').filter((_, el) => /\/augment\/\d+-/.test($(el).attr('href') || '')).first()
    if (!a.length) return
    const rid = (a.attr('href') || '').match(/\/augment\/(\d+)-/)?.[1]
    const tds = $(tr).find('td')
    if (!rid || tds.length < 2) return
    const name = $(tds[0]).text().replace(/\s+/g, ' ').trim()
    const stat = $(tds[1]).text().replace(/\s+/g, ' ').trim()
    out[rid] = {
      name,
      score: stat.includes('综合评分') ? pct(stat.split('综合评分').pop()) : null,
      winRate: stat.includes('胜率') ? pct(stat.split('胜率').pop()) : null,
    }
  })
  return out
}

// ---------------------------------------------------------------- ARAMKit
function parseArkRows(html, rowSel, nameSel, idFrom) {
  const $ = cheerio.load(html)
  const out = {}
  $(rowSel).each((_, row) => {
    const rid = idFrom($, row)
    if (!rid) return
    const nameEl = $(row).find(nameSel).first()
    const name = nameEl.length ? nameEl.text().replace(/\s+/g, ' ').trim() : ''
    const stats = {}
    $(row).find('span.row-stat').each((_, sp) => {
      const strong = $(sp).find('strong').first()
      const small = $(sp).find('small').first()
      if (strong.length && small.length) {
        const key = small.text().trim().toLowerCase().replace(/\s/g, '')
        stats[key] = pct(strong.text())
      }
    })
    const tierEl = $(row).find('span.tier-badge').first()
    out[rid] = {
      name,
      winRate: stats.winrate ?? null,
      pickRate: stats.pickrate ?? null,
      tier: tierEl.length ? tierEl.text().trim() : null,
    }
  })
  return out
}

function arkHeroId($, row) {
  const img = $(row).find('img.champion-icon').first()
  const src = img.attr('src') || ''
  return src.match(/\/champion\/(\d+)-/)?.[1] || null
}

function arkAugId($, row) {
  const img = $(row).find('img.augment-icon').first()
  const src = img.attr('src') || ''
  return src.match(/\/augment\/(\d+)-/)?.[1] || null
}

// ---------------------------------------------------------------- 共识计算
const TIER_WEIGHT = { S: 4, '1': 4, T1: 4, A: 3, '2': 3, T2: 3, B: 2, '3': 2, T3: 2, C: 1, '4': 1, T4: 1, '5': 0, T5: 0 }

function tierNum(t) {
  if (t == null) return null
  return TIER_WEIGHT[String(t).trim().toUpperCase()] ?? null
}

function consensus(...sources) {
  const wins = sources.filter((s) => s && s.winRate != null).map((s) => s.winRate).sort((a, b) => a - b)
  const tiers = sources.filter((s) => s && s.tier != null).map((s) => tierNum(s.tier)).filter((x) => x != null)
  let med = null
  if (wins.length) {
    const n = wins.length
    med = Math.round((n % 2 ? wins[n >> 1] : (wins[n / 2 - 1] + wins[n / 2]) / 2) * 100) / 100
  }
  let tier = null
  if (tiers.length) tier = tiers.sort((a, b) => tiers.filter((x) => x === b).length - tiers.filter((x) => x === a).length)[0]
  return {
    winRate: med,
    tierLevel: tier,
    sources: sources.filter(Boolean).length,
    spread: wins.length >= 2 ? Math.round((wins[wins.length - 1] - wins[0]) * 100) / 100 : null,
  }
}

async function main() {
  console.log('[1/5] 读取 aramgg 基准数据 ...')
  const champions = readJson(path.join(PUB_DATA, 'champions.json'))
  const augments = readJson(path.join(PUB_DATA, 'augments.json'))
  const aramggH = {}
  for (const c of champions) {
    aramggH[String(c.id)] = { name: c.name, tier: c.tier, winRate: c.winRate, pickRate: c.pickRate, rank: c.rank }
  }
  const aramggA = {}
  for (const [k, v] of Object.entries(augments)) aramggA[String(k)] = { name: v.name }

  console.log('[2/5] 抓 Hexdata 英雄/海克斯榜 ...')
  const hdH = parseHexdataHeroes(await fetchCached(BASE_HEXDATA + '/heroes', cached('hexdata_heroes.html'), { offline: OFFLINE }))
  const hdA = parseHexdataAugments(await fetchCached(BASE_HEXDATA + '/augments', cached('hexdata_augments.html'), { offline: OFFLINE }))
  console.log(`      Hexdata: ${Object.keys(hdH).length} 英雄 / ${Object.keys(hdA).length} 海克斯`)

  console.log('[3/5] 抓 ARAMKit 英雄/海克斯榜 ...')
  const akH = parseArkRows(
    await fetchCached(BASE_ARK + '/en-US/champions', cached('aramkit_champions.html'), { offline: OFFLINE }),
    'a.table-row.champion-row', 'span.name-cell strong', arkHeroId)
  const akA = parseArkRows(
    await fetchCached(BASE_ARK + '/en-US/augments', cached('aramkit_augments.html'), { offline: OFFLINE }),
    'a.table-row.augment-table-row', 'span.augment-name-text strong', arkAugId)
  console.log(`      ARAMKit: ${Object.keys(akH).length} 英雄 / ${Object.keys(akA).length} 海克斯`)

  console.log('[4/5] 按 Riot ID 对齐并计算共识 ...')
  const heroes = {}
  for (const [rid, base] of Object.entries(aramggH)) {
    const hd = hdH[rid]
    const ak = akH[rid]
    heroes[rid] = {
      name: base.name || hd?.name || ak?.name || null,
      aramgg: base, hexdata: hd, aramkit: ak,
      consensus: consensus(base, hd, ak),
    }
  }
  const augmentsOut = {}
  const allIds = new Set([...Object.keys(aramggA), ...Object.keys(hdA), ...Object.keys(akA)])
  for (const rid of allIds) {
    const ag = aramggA[rid]
    const hd = hdA[rid]
    const ak = akA[rid]
    augmentsOut[rid] = {
      name: ag?.name || hd?.name || ak?.name || null,
      aramgg: ag, hexdata: hd, aramkit: ak,
      consensus: consensus(hd, ak),
    }
  }

  console.log('[5/5] 写出 crossref.json ...')
  const doc = {
    meta: {
      updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      patch: '16.22 / 26.22',
      sources: [
        { key: 'aramgg', name: 'ARAMGG / dtodo', url: 'https://aramgg.com/zh-CN' },
        { key: 'hexdata', name: 'Hexdata', url: 'https://hexdata.com.cn' },
        { key: 'aramkit', name: 'ARAMKit', url: 'https://aramkit.com' },
      ],
      counts: {
        heroes: Object.keys(heroes).length, augments: Object.keys(augmentsOut).length,
        hexdataHeroes: Object.keys(hdH).length, hexdataAugments: Object.keys(hdA).length,
        aramkitHeroes: Object.keys(akH).length, aramkitAugments: Object.keys(akA).length,
      },
      note: '多源胜率口径/样本不同，共识值仅供交叉参考，不代表官方数据。',
    },
    heroes,
    augments: augmentsOut,
  }
  writeJson(path.join(PUB_DATA, 'crossref.json'), doc, 1)
  console.log(`      完成 -> ${path.join(PUB_DATA, 'crossref.json')}`)
  console.log(`      英雄 ${Object.keys(heroes).length} / 海克斯 ${Object.keys(augmentsOut).length}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
