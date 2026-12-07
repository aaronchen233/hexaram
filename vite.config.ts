import { spawn, type ChildProcess } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'

const ROOT = path.dirname(fileURLToPath(import.meta.url))

type JobStatus = 'running' | 'success' | 'failed' | 'cancelled'

interface UpdateJob {
  id: string
  status: JobStatus
  logs: string[]
  clients: Set<ServerResponse>
  child?: ChildProcess
  startedAt: number
  finishedAt?: number
}

let activeJob: UpdateJob | null = null
const jobs = new Map<string, UpdateJob>()

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

function emit(job: UpdateJob, event: 'log' | 'done', data: Record<string, unknown>): void {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of job.clients) {
    try {
      res.write(frame)
    } catch {
      job.clients.delete(res)
    }
  }
}

function pushLog(job: UpdateJob, line: string): void {
  job.logs.push(line)
  if (job.logs.length > 2000) job.logs.shift()
  emit(job, 'log', { text: line })
}

function finishJob(job: UpdateJob, status: Exclude<JobStatus, 'running'>): void {
  if (job.status !== 'running') return
  job.status = status
  job.finishedAt = Date.now()
  emit(job, 'done', { status })
  for (const res of job.clients) {
    try {
      res.end()
    } catch {
      // ignore
    }
  }
  job.clients.clear()
  if (activeJob?.id === job.id) activeJob = null
}

function startJob(): UpdateJob {
  if (activeJob?.status === 'running') {
    throw Object.assign(new Error('已有更新任务正在运行'), { jobId: activeJob.id, conflict: true })
  }

  const job: UpdateJob = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'running',
    logs: [],
    clients: new Set(),
    startedAt: Date.now(),
  }
  activeJob = job
  jobs.set(job.id, job)

  pushLog(job, `▶ 开始更新数据（${new Date().toLocaleString('zh-CN')}）`)

  // 数据更新已迁移到 Node.js，无需外部 Python 解释器
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'update_all.mjs')], {
    cwd: ROOT,
    windowsHide: true,
  })
  job.child = child

  let buffer = ''
  const onChunk = (chunk: Buffer) => {
    buffer += chunk.toString('utf8')
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) pushLog(job, line)
  }
  child.stdout?.on('data', onChunk)
  child.stderr?.on('data', onChunk)

  child.on('error', (err) => {
    pushLog(job, `✖ 启动更新程序失败：${err.message}`)
    finishJob(job, 'failed')
  })

  child.on('close', (code) => {
    if (buffer.trim()) pushLog(job, buffer.trim())
    pushLog(job, code === 0 ? '✔ 数据更新完成' : `✖ 数据更新失败（退出码 ${code}）`)
    finishJob(job, code === 0 ? 'success' : 'failed')
  })

  return job
}

function cancelJob(): void {
  if (!activeJob || activeJob.status !== 'running') return
  const job = activeJob
  pushLog(job, '■ 已请求取消更新')
  job.child?.kill()
  finishJob(job, 'cancelled')
}

function streamLogs(job: UpdateJob, req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write(': connected\n\n')

  for (const line of job.logs) {
    res.write(`event: log\ndata: ${JSON.stringify({ text: line })}\n\n`)
  }

  if (job.status !== 'running') {
    res.write(`event: done\ndata: ${JSON.stringify({ status: job.status })}\n\n`)
    res.end()
    return
  }

  job.clients.add(res)
  req.on('close', () => job.clients.delete(res))
}

function localUpdateApi(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url || '/', 'http://localhost')

    if (!url.pathname.startsWith('/api/update-data')) {
      next()
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/update-data/start') {
      try {
        const job = startJob()
        sendJson(res, 200, { jobId: job.id })
      } catch (err: unknown) {
        const e = err as Error & { conflict?: boolean; jobId?: string }
        sendJson(res, e.conflict ? 409 : 500, {
          error: e.message,
          jobId: e.jobId ?? null,
        })
      }
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/update-data/status') {
      sendJson(res, 200, {
        status: activeJob?.status ?? 'idle',
        running: activeJob?.status === 'running',
        jobId: activeJob?.id ?? null,
      })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/update-data/stream') {
      const jobId = url.searchParams.get('jobId') || ''
      const job = jobs.get(jobId)
      if (!job) {
        sendJson(res, 404, { error: '任务不存在' })
        return
      }
      streamLogs(job, req, res)
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/update-data/cancel') {
      cancelJob()
      sendJson(res, 200, { ok: true })
      return
    }

    sendJson(res, 404, { error: '接口不存在' })
  }

  return {
    name: 'hexaram-local-update-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

export default defineConfig({
  // Vercel 等静态托管下没有本地 Vite 中间件，前端据此隐藏“更新数据”按钮。
  define: { __STATIC_DEPLOY__: JSON.stringify(!!process.env.VERCEL) },
  plugins: [vue(), tailwindcss(), localUpdateApi()],
  resolve: {
    alias: {
      '@': path.resolve(ROOT, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 8650,
    strictPort: false,
    // 更新脚本会写 public/data、tools/raw 等文件；忽略这些目录，
    // 避免抓取过程中每写一个临时文件就触发整页 reload 造成闪屏
    watch: {
      ignored: ['**/public/**', '**/tools/**'],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 8650,
    strictPort: false,
  },
})
