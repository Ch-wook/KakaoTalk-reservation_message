'use client'

import { useEffect, useState, useCallback } from 'react'
import { getSchedules } from '@/lib/supabase'
import ScheduleForm from '@/components/schedule-form'
import ScheduleList from '@/components/schedule-list'
import AgentStatus from '@/components/agent-status'
import type { Schedule } from '@/types'

export default function DashboardPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)

  const fetchSchedules = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getSchedules()
      setSchedules(data)
    } catch (err) {
      console.error('예약 목록 조회 실패:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSchedules()
    const interval = setInterval(fetchSchedules, 30_000)
    return () => clearInterval(interval)
  }, [fetchSchedules])

  function handleCreated(schedule: Schedule) {
    setSchedules((prev) => [schedule, ...prev])
    fetchSchedules()
  }

  function handleDeleted(id: string) {
    setSchedules((prev) => prev.filter((s) => s.id !== id))
  }

  return (
    <div className="space-y-6">
      {/* 헤더 + 에이전트 상태 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">대시보드</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            예약 메시지를 등록하면 로컬 에이전트가 카카오톡으로 자동 발송합니다.
          </p>
        </div>
        <AgentStatus />
      </div>

      {/* 에이전트 실행 안내 */}
      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
        <span className="mt-0.5 text-lg">🤖</span>
        <div>
          <strong>PC에서 에이전트 실행 필요</strong>
          <p className="mt-0.5 text-blue-700">
            <code className="rounded bg-blue-100 px-1 font-mono text-xs">python agent/agent.py</code> 를 실행하고,
            카카오톡 PC 버전이 로그인된 상태를 유지하세요.
            우측 상단 상태 표시로 연결 여부를 확인할 수 있습니다.
          </p>
        </div>
      </div>

      {/* 2열 레이아웃 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[440px_1fr]">
        <ScheduleForm onCreated={handleCreated} />
        <ScheduleList
          schedules={schedules}
          loading={loading}
          onRefresh={fetchSchedules}
          onDeleted={handleDeleted}
        />
      </div>
    </div>
  )
}
