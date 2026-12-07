// 从 aramkit.cn 补全描述为空或带 ? 占位符的海克斯完整效果文本
import path from 'node:path'
import { TOOLS, fetchText, readJson, writeJson } from './common.mjs'

// ARAMKit 未收录的海克斯，手动维护的描述
const MANUAL_DESC = {
  '1400': '在你阵亡时，朝击杀你的敌人发动一辆列车，对它命中的每个敌人造成150-1000（+50%法术强度）（+80%额外攻击力）（+15%最大生命值）物理伤害。这个列车不会停下。',
  '2046': '每20-35秒身边会出现魄罗点心。喂食魄罗可获得「魄罗之爱」层数，达到5层时解锁召唤师技能【魄罗冲锋】。喂食更多魄罗能增加发射的波次（额外波次门槛：12/20/30/44/63/90/129/187/275）。施放魄罗冲锋会发射魄罗，对敌方英雄造成50-100（+20每层）物理伤害。魄罗只能命中单个敌人，且只有第一波冲锋会击飞敌人。',
  '2109': '再次施放【所选技能】技能时会产生爆炸，并回到你的原本位置。',
}

async function main() {
  const file = path.join(TOOLS, 'augments.json')
  const raw = readJson(file)
  // 需要补全：描述含 ? 占位符，或描述完全为空（新海克斯在 ARAMGG 尚未收录效果文本）
  const need = Object.entries(raw).filter(
    ([, a]) => a.enabled && (!String(a.description || '').trim() || /[?？]/.test(a.description || '')),
  )
  if (!need.length) {
    console.log('描述补全: 无需处理')
    return
  }

  // 列表页：名字 -> slug
  const html = await fetchText('https://aramkit.cn/zh-CN/augments')
  const slugByName = {}
  const re = /href="\/zh-CN\/augments\/([a-z0-9-]+)"/g
  let m
  while ((m = re.exec(html)) !== null) {
    const seg = html.slice(m.index + m[0].length, m.index + m[0].length + 3000)
    const nm = seg.match(/<strong>([^<]+)<\/strong>/)
    if (nm && !(nm[1].trim() in slugByName)) slugByName[nm[1].trim()] = m[1]
  }
  console.log(`描述补全: ${need.length} 个待处理，ARAMKit 收录 ${Object.keys(slugByName).length} 个`)

  let fixed = 0
  const missed = []
  for (const [aid, a] of need) {
    if (aid in MANUAL_DESC) {
      a.description = MANUAL_DESC[aid]
      a.tooltip = MANUAL_DESC[aid]
      fixed++
      continue
    }
    const slug = slugByName[a.displayName]
    if (!slug) { missed.push(a.displayName); continue }
    let page
    try {
      page = await fetchText(`https://aramkit.cn/zh-CN/augments/${slug}`)
    } catch { missed.push(a.displayName); continue }

    const doc = page.match(/<div class="game-tooltip-document">([\s\S]*?)<\/div><div class="game-tooltip-block" data-role="footer"/)
      || page.match(/<div class="game-tooltip-document">([\s\S]*?)<\/div>\s*<\/div>/)
    if (!doc) { missed.push(a.displayName); continue }

    const lines = []
    const blockRe = /data-role="paragraph">([\s\S]*?)<\/div>/g
    let bm
    while ((bm = blockRe.exec(doc[1])) !== null) {
      const text = [...bm[1].matchAll(/<span class="game-tooltip-text"[^>]*>([^<]*)<\/span>/g)]
        .map((x) => x[1]).join('')
        .replace(/<[^>]+>/g, '').trim()
      if (text) lines.push(text)
    }
    const desc = lines.join('\n').trim()
    if (desc && !desc.includes('【?')) {
      a.description = desc
      a.tooltip = desc
      fixed++
    } else {
      missed.push(a.displayName)
    }
  }

  writeJson(file, raw, 1)
  console.log(`描述补全: 修复 ${fixed} 个` + (missed.length ? `，未匹配 ${missed.length} 个: ${missed.slice(0, 8).join(', ')}` : ''))
}

main().catch((e) => { console.error(e); process.exit(1) })
