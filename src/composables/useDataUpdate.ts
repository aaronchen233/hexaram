import { onMounted, onUnmounted, ref, shallowRef } from 'vue'

type UpdateStatus = 'idle' | 'running' | 'success' | 'failed' | 'cancelled'

interface StreamEvent {
  text?: string
  status?: UpdateStatus
}

export function useDataUpdate(onUpdated?: () => void) {
  const logs = ref<string[]>([])
  const running = shallowRef(false)
  const status = shallowRef<UpdateStatus>('idle')
  const error = shallowRef('')

  let source: EventSource | null = null

  function closeStream(): void {
    source?.close()
    source = null
  }

  function attach(jobId: string): void {
    closeStream()
    running.value = true
    status.value = 'running'
    error.value = ''

    source = new EventSource(`/api/update-data/stream?jobId=${encodeURIComponent(jobId)}`)

    source.addEventListener('log', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as StreamEvent
        if (typeof data.text === 'string') logs.value.push(data.text)
      } catch {
        // ignore malformed frame
      }
    })

    source.addEventListener('done', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as StreamEvent
        status.value = data.status ?? 'failed'
      } catch {
        status.value = 'failed'
      }
      running.value = false
      if (status.value === 'success') {
        error.value = ''
        onUpdated?.()
      } else if (status.value === 'failed') {
        error.value = '更新失败，旧数据仍可正常使用。'
      } else if (status.value === 'cancelled') {
        error.value = '已取消本次更新。'
      }
      closeStream()
    })

    source.onerror = () => {
      if (!running.value) return
      logs.value.push('⚠ 日志连接中断，请刷新页面查看最终状态。')
      running.value = false
      status.value = 'failed'
      error.value = '日志连接中断'
      closeStream()
    }
  }

  async function start(): Promise<void> {
    if (running.value) return
    logs.value = ['▶ 正在连接本地更新服务…']
    status.value = 'running'
    running.value = true
    error.value = ''

    try {
      const res = await fetch('/api/update-data/start', { method: 'POST' })
      const data = (await res.json()) as { jobId?: string; error?: string }
      if (!res.ok && res.status !== 409) {
        throw new Error(data.error || `HTTP ${res.status}`)
      }
      if (!data.jobId) throw new Error(data.error || '未获得任务编号')
      if (res.status === 409) logs.value = ['已有一个更新任务在运行，正在接入其日志…']
      attach(data.jobId)
    } catch (err) {
      running.value = false
      status.value = 'failed'
      error.value = err instanceof Error ? err.message : String(err)
      logs.value = [
        `✖ 无法启动更新：${error.value}`,
        '请确认是通过「启动网站.vbs」打开的页面。',
      ]
    }
  }

  async function cancel(): Promise<void> {
    try {
      await fetch('/api/update-data/cancel', { method: 'POST' })
      logs.value.push('■ 已发送取消请求')
    } catch {
      error.value = '取消请求发送失败'
    }
  }

  onMounted(async () => {
    try {
      const res = await fetch('/api/update-data/status')
      if (!res.ok) return
      const data = (await res.json()) as { running?: boolean; jobId?: string }
      if (data.running && data.jobId) {
        logs.value = ['已接入正在运行的更新任务…']
        attach(data.jobId)
      }
    } catch {
      // 静态部署时没有本地更新接口，保持静默。
    }
  })

  onUnmounted(closeStream)

  return { logs, running, status, error, start, cancel }
}
