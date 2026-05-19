'use client'

import { useEffect, useState } from 'react'
import { getAgentStatus } from '@/lib/supabase'

type Status = 'online' | 'no-kakao' | 'offline' | 'loading'

const STATUS_CONFIG: Record<Status, { dot: string; label: string }> = {
  loading:   { dot: 'bg-gray-300',   label: '상태 확인 중...' },
  online:    { dot: 'bg-green-500',  label: '에이전트 실행 중 · 카카오톡 연결됨' },
  'no-kakao':{ dot: 'bg-yellow-500', label: '에이전트 실행 중 · 카카오톡 미실행' },
  offline:   { dot: 'bg-red-500',    label: '에이전트 오프라인 (agent.py 실행 필요)' },
}

export default function AgentStatus() {
  const [status, setStatus] = useState<Status>('loading')
  const [lastSeen, setLastSeen] = useState<string>('')

  async function check() {
    const data = await getAgentStatus()
    if (!data?.last_seen) { setStatus('offline'); return }

    const diffMs = Date.now() - new Date(data.last_seen).getTime()
    if (diffMs > 2 * 60 * 1000) {
      setStatus('offline')
    } else {
      setStatus(data.kakao_running ? 'online' : 'no-kakao')
    }
    setLastSeen(new Date(data.last_seen).toLocaleTimeString('ko-KR'))
  }

  useEffect(() => {
    check()
    const iv = setInterval(check, 30_000)
    return () => clearInterval(iv)
  }, [])

  const cfg = STATUS_CONFIG[status]

  return (
    <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-white px-3 py-1.5 shadow-sm">
      <div className={`h-2 w-2 rounded-full ${cfg.dot} ${status !== 'loading' ? 'animate-pulse' : ''}`} />
      <span className="text-xs text-gray-600">{cfg.label}</span>
      {lastSeen && (
        <span className="text-xs text-gray-400">({lastSeen})</span>
      )}
    </div>
  )
}
