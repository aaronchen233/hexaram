// 数据更新流程入口：串联各步骤并逐行输出进度（Vite 中间件通过 stdout 收集）
import { spawn } from 'node:child_process'
import path from 'node:path'
import { TOOLS, PUB_DATA, readJson } from './common.mjs'

const STEPS = [
  ['1/8', 'scrape.mjs', '抓取 ARAMGG 英雄与海克斯数据'],
  ['2/8', 'scrape_ark_builds.mjs', '抓取 ARAMKit 核心三件套'],
  ['3/8', 'patch_augments.mjs', '修补海克斯图标'],
  ['4/8', 'patch_desc.mjs', '修补海克斯描述'],
  ['5/8', 'prepare_data.mjs', '整理站点数据并下载缺失图标'],
  ['6/8', 'scrape_sources.mjs', '构建跨数据源校验资料'],
  ['7/8', 'verify_details.mjs', '校验英雄逐项详情'],
]

function log(msg) { console.log(msg) }

// 收尾自检：新海克斯在数据源里可能没有效果描述，patch_desc 未能补全时在此显式告警，避免静默漏掉
function checkDescriptions() {
  try {
    const catalog = readJson(path.join(PUB_DATA, 'augments.json'))
    const items = Array.isArray(catalog) ? catalog : Object.values(catalog)
    const empty = items.filter((a) => a && !String(a.desc || '').trim())
    if (empty.length) {
      log(`[WARN] ${empty.length} 条海克斯缺少效果描述: ${empty.slice(0, 12).map((a) => a.name).join('、')}${empty.length > 12 ? ' 等' : ''}`)
      log('[WARN] 这些条目在 ARAMGG 源数据里描述为空，且 ARAMKit 未收录或页面结构变化导致补丁未命中。')
    } else {
      log('[OK] 效果描述完整性检查: 全部海克斯均有描述')
    }
  } catch (e) {
    log(`[WARN] 描述完整性检查跳过: ${e.message}`)
  }
}

// 源站改版时数据会静默写坏：核心装备变成单件、胜率/选取率全空（2026-12-09 线上事故）。
// 这里做硬自检——不合格直接抛错退出，让 GitHub Actions 停止提交和部署坏数据。
// 同时校验多流派结构：ark_builds 里有多流派的英雄，产出数据也必须有对应多个 build。
function checkBuildStats() {
  const champs = readJson(path.join(PUB_DATA, 'champions.json'))
  const arr = Array.isArray(champs) ? champs : Object.values(champs)
  let total = 0
  let bad = 0
  const badSample = []
  for (const c of arr) {
    for (const b of c.builds || []) {
      for (const r of b.core || []) {
        total++
        const ok = r.winRate != null && r.pickRate != null && (r.items?.length || 0) === 3
        if (!ok) {
          bad++
          if (badSample.length < 8) badSample.push(`${c.name} | ${(r.items || []).map((i) => i.name).join('/')} | 胜${r.winRate} 选${r.pickRate}`)
        }
      }
    }
  }
  if (!total) throw new Error('核心装备数据为空，拒绝提交')
  if (bad) {
    throw new Error(`${bad}/${total} 条核心装备不是三件套或缺少胜率/选取率，拒绝提交。样例:\n  ${badSample.join('\n  ')}`)
  }
  log(`[OK] 核心三件套完整性检查: ${total} 条均为 3 件且有胜率/选取率`)

  // 多流派结构校验：至少要有相当数量的英雄是多方案，防止退化成单件/单方案
  const multi = arr.filter((c) => (c.builds || []).length > 1).length
  if (multi < 30) {
    throw new Error(`只有 ${multi} 个英雄有多套出装方案，疑似多流派数据丢失，拒绝提交`)
  }
  log(`[OK] 多流派出装检查: ${multi} 个英雄有多套方案`)
}

function runScript(script) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(TOOLS, script)], {
      cwd: TOOLS,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const onData = (buf) => process.stdout.write(buf)
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${script} 退出码 ${code}`))
    })
  })
}

async function main() {
  log('='.repeat(48))
  log('  海克斯大乱斗助手 · 数据更新（Node.js）')
  log('='.repeat(48))
  try {
    for (const [step, script, title] of STEPS) {
      log(`[${step}] ${title}…`)
      await runScript(script)
    }
    checkDescriptions()
    checkBuildStats()
    log('[8/8] 完成。Vue 页面将自动重新读取 public/data 中的新数据。')
  } catch (e) {
    log('')
    log(`[ERROR] 更新失败: ${e.message}`)
    process.exit(1)
  }
}

main()
