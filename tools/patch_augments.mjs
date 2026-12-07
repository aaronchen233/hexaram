// 从 aramgg.com 海克斯列表页补全图鉴中缺失的新海克斯（名字/稀有度/图标/简述）
import path from 'node:path'
import fs from 'node:fs'
import { TOOLS, ROOT, fetchText, readJson, writeJson } from './common.mjs'

const RAR = { '白银': 0, '黄金': 1, '棱彩': 2 }

// 数据站还没收录的全新海克斯，手动维护；id 用 9000+ 占位
const MANUAL_AUGMENTS = {
  '9001': {
    displayName: '单曲红人',
    rarity: 1,
    description: '每拥有100技能急速，【恶意魔印】技能的伤害就会提升75%，但它不再受益于技能急速。',
  },
}

async function main() {
  const html = await fetchText('https://aramgg.com/zh-CN/augments')
  const file = path.join(TOOLS, 'augments.json')
  const raw = readJson(file)
  const added = []

  // 手动占位条目入库
  for (const [mid, ma] of Object.entries(MANUAL_AUGMENTS)) {
    const exists = !(mid in raw) && !Object.values(raw).some((a) => a.displayName === ma.displayName)
    if (exists) {
      raw[mid] = {
        id: Number(mid),
        name: '',
        displayName: ma.displayName,
        rarity: ma.rarity,
        enabled: true,
        iconLarge: '',
        iconSmall: '',
        description: ma.description,
        tooltip: ma.description,
      }
      added.push(ma.displayName + '(手动)')
    }
  }

  // 列表页 article 解析（保持与 Python 正则版一致）
  for (const chunk of html.split('<article').slice(1)) {
    const m = chunk.match(/href="\/zh-CN\/augments\/(\d+)"[^>]*?(?:title="([^"]*)")?/)
    if (!m) continue
    const aid = m[1]
    const title = m[2] || ''
    const icon = chunk.match(/augment-icons\/([^"]+)/)
    const name = chunk.match(/truncate text-center text-sm font-medium[^"]*">([^<]+)</)
    const rar = chunk.match(/rounded border[^>]*>(白银|黄金|棱彩)</)
    if (!(icon && name && rar) || aid in raw) continue
    const dname = name[1].trim()

    // 官方收录了手动占位条目：迁移图标到正式 id，删除占位
    const placeholder = Object.keys(raw).find(
      (k) => Number(k) >= 9000 && raw[k].displayName === dname,
    )
    if (placeholder) {
      const oldIcon = path.join(ROOT, 'public', 'icons', 'augments', `${placeholder}.png`)
      const newIcon = path.join(ROOT, 'public', 'icons', 'augments', `${aid}.png`)
      if (fs.existsSync(oldIcon) && !fs.existsSync(newIcon)) fs.renameSync(oldIcon, newIcon)
      delete raw[placeholder]
    }
    const iconfile = icon[1]
    raw[aid] = {
      id: Number(aid),
      name: '',
      displayName: dname,
      rarity: RAR[rar[1]],
      enabled: true,
      iconLarge: iconfile,
      iconSmall: iconfile.replace('_large.png', '_small.png'),
      description: title,
      tooltip: title,
    }
    added.push(dname)
  }

  if (added.length) writeJson(file, raw, 1)
  console.log(`图鉴补全: 新增 ${added.length} 个` + (added.length > 5 ? ` (${added.slice(0, 5).join(', ')}...)` : ''))
}

main().catch((e) => { console.error(e); process.exit(1) })
