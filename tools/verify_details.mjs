// 数据更新时的深度交叉验证：ARAMGG vs ARAMKit，输出 detail_check.json
import path from 'node:path'
import fs from 'node:fs'
import { ROOT, TOOLS, PUB_DATA, fetchJson, mapLimit, readJson, writeJson } from './common.mjs'

const CACHE = path.join(TOOLS, 'raw_sources', 'aramkit_details')
const DATA_ENDPOINT = 'https://data.aramkit.com'
const VERSIONS_URL = `${DATA_ENDPOINT}/data/versions.json`

function iconId(url) {
  return Number((url || '').match(/\/(\d+)\.(?:png|jpg|webp)/)?.[1]) || null
}

function overlap(a, b, limit = 20) {
  const sa = new Set(a.slice(0, limit))
  const sb = new Set(b.slice(0, limit))
  if (!sa.size || !sb.size) return [0, 0.0]
  const inter = [...sa].filter((x) => sb.has(x)).length
  return [inter, Math.round(inter / Math.min(sa.size, sb.size) * 10000) / 10000]
}

function compare(champ, ak) {
  const cg = champ.augments || []
  const ag = ak.augments?.all || []
  const [aHits, aRate] = overlap(cg.map((x) => x.id), ag.map((x) => x.id))

  // 组合：ARAMGG 三个一组，ARAMKit 两个一组，用二元子集覆盖率比对
  const ggPairs = new Set()
  for (const c of champ.combos || []) {
    const ids = c.ids || []
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) ggPairs.add(JSON.stringify([ids[i], ids[j]].sort((x, y) => x - y)))
    }
  }
  const akPairs = new Set((ak.augmentCombinations || [])
    .map((c) => JSON.stringify([...(c.augmentIds || [])].sort((x, y) => x - y)))
    .filter((s) => JSON.parse(s).length === 2))
  const comboHits = [...ggPairs].filter((p) => akPairs.has(p)).length
  const comboRate = ggPairs.size ? Math.round(comboHits / ggPairs.size * 10000) / 10000 : 0.0

  // 装备：从图标文件名取 Riot 数字 ID
  const ggItems = []
  for (const b of champ.builds || []) {
    for (const row of b.core || []) {
      for (const it of row.items || []) {
        const iid = iconId(it.icon)
        if (iid) ggItems.push(iid)
      }
    }
  }
  const akItems = (ak.items?.filtered?.all || []).map((x) => x.id)
  const [itemHits, itemRate] = overlap(ggItems, akItems)

  // 召唤师技能
  const ggSpells = (champ.summonerSpells || [])
    .flatMap((s) => (s.icons || []).map(iconId)).filter(Boolean)
  const akSpells = (ak.summoners || []).map((s) => s.spells?.[0]?.id)
  const [spellHits, spellRate] = overlap(ggSpells, akSpells, 10)

  return {
    augmentTop: { hits: aHits, rate: aRate, sourceTop: ag.length },
    comboPairs: { hits: comboHits, rate: comboRate, aramggPairs: ggPairs.size, aramkitPairs: akPairs.size },
    items: { hits: itemHits, rate: itemRate },
    summonerSpells: { hits: spellHits, rate: spellRate },
    skillOrders: {
      aramggTop: champ.skillOrders?.[0]?.order || null,
      aramkitTop: ak.skills?.[0]?.order || null,
    },
  }
}

async function main() {
  const champions = readJson(path.join(PUB_DATA, 'champions.json'))
  const versions = await fetchJson(VERSIONS_URL)
  const row = versions.versions?.find((v) => v.version === '16.22') || versions.versions?.[0]
  if (!row) throw new Error('ARAMKit versions 无数据')
  const base = `${DATA_ENDPOINT}/${row.dataPath}/stats/all`
  console.log(`[info] ARAMKit dataset: ${row.version} ${row.dataPath}`)

  let done = 0
  const pairs = await mapLimit(champions, 6, async (c) => {
    const cid = String(c.id)
    try {
      const ak = await fetchJson(`${base}/champion-details/${cid}.json`, path.join(CACHE, `${cid}.json`))
      return [cid, { name: c.name, ...compare(c, ak) }]
    } catch (e) {
      return [cid, { name: c.name, error: e.message }]
    } finally {
      done++
      if (done % 25 === 0) console.log(`[info] ${done}/${champions.length} heroes checked`)
    }
  })
  const results = Object.fromEntries(pairs)

  const ok = Object.values(results).filter((v) => !v.error)
  function avg(key) {
    const vals = ok.map((v) => v[key]?.rate).filter((x) => x != null)
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10000) / 10000 : 0.0
  }
  const doc = {
    meta: {
      updatedAt: new Date().toISOString(),
      sources: ['aramgg', 'aramkit'],
      note: '更新时的深度交叉验证记录：海克斯Top20、组合二元子集、装备Top20、召唤师技能Top10；技能加点仅并列记录榜首。',
      averages: {
        augmentTopRate: avg('augmentTop'),
        comboPairRate: avg('comboPairs'),
        itemRate: avg('items'),
        spellRate: avg('summonerSpells'),
      },
    },
    heroes: results,
  }
  writeJson(path.join(PUB_DATA, 'detail_check.json'), doc, 2)
  console.log(`[ok] public/data/detail_check.json  heroes=${Object.keys(results).length} errors=${Object.keys(results).length - ok.length}`)
  console.log(`[ok] averages: ${JSON.stringify(doc.meta.averages)}`)
}

main().catch((e) => { console.error('[ERROR]', e.message); process.exit(1) })
