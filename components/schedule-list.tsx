'use client'

import { useState } from 'react'
import { Trash2, RefreshCw, MessageSquare, ImageIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { deleteSchedule } from '@/lib/supabase'
import { formatKSTDateTime } from '@/lib/utils'
import type { Schedule, ScheduleStatus } from '@/types'

interface ScheduleListProps {
  schedules: Schedule[]
  loading: boolean
  onRefresh: () => void
  onDeleted: (id: string) => void
}

function getImageUrls(imageUrl: string | null): string[] {
  if (!imageUrl) return []
  try {
    const parsed = JSON.parse(imageUrl)
    if (Array.isArray(parsed)) return parsed
  } catch {}
  return [imageUrl]
}

const STATUS_LABEL: Record<ScheduleStatus, string> = {
  PENDING: '대기중',
  PROCESSING: '발송중',
  SUCCESS: '성공',
  FAILED: '실패',
}

const STATUS_VARIANT: Record<ScheduleStatus, 'pending' | 'processing' | 'success' | 'failed'> = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  FAILED: 'failed',
}

export default function ScheduleList({
  schedules,
  loading,
  onRefresh,
  onDeleted,
}: ScheduleListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function handleDelete(id: string) {
    if (!confirm('이 예약을 삭제하시겠습니까?')) return
    setDeletingId(id)
    try {
      await deleteSchedule(id)
      onDeleted(id)
    } catch {
      alert('삭제에 실패했습니다.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquare className="h-5 w-5 text-yellow-500" />
            예약 목록
          </CardTitle>
          <CardDescription className="mt-1">
            총 {schedules.length}개의 예약이 있습니다.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading} className="gap-1.5">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          새로고침
        </Button>
      </CardHeader>
      <CardContent>
        {schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <MessageSquare className="mb-3 h-10 w-10 opacity-30" />
            <p className="text-sm">예약된 메시지가 없습니다.</p>
            <p className="text-xs">위 폼에서 새 예약을 추가해보세요.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[30%]">메시지</TableHead>
                <TableHead className="w-[20%]">발송 예정</TableHead>
                <TableHead className="w-[30%]">대상 채팅방</TableHead>
                <TableHead className="w-[10%] text-center">상태</TableHead>
                <TableHead className="w-[10%] text-center">관리</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedules.map((schedule) => (
                <TableRow key={schedule.id}>
                  {/* 메시지 + 이미지 미리보기 */}
                  <TableCell className="font-medium">
                    {schedule.message && (
                      <p className="line-clamp-2 max-w-xs text-sm text-gray-900">
                        {schedule.message}
                      </p>
                    )}
                    {schedule.image_url && (() => {
                      const urls = getImageUrls(schedule.image_url)
                      const httpUrls = urls.filter((u) => u.startsWith('http'))
                      const localUrls = urls.filter((u) => !u.startsWith('http'))
                      return (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {httpUrls.map((url, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={i}
                              src={url}
                              alt={`이미지 ${i + 1}`}
                              className="h-12 w-12 rounded border border-gray-200 object-cover"
                              title={url}
                            />
                          ))}
                          {localUrls.map((p, i) => (
                            <div
                              key={i}
                              className="flex h-12 w-12 items-center justify-center rounded border border-gray-200 bg-gray-50"
                              title={p}
                            >
                              <ImageIcon className="h-5 w-5 text-gray-400" />
                            </div>
                          ))}
                        </div>
                      )
                    })()}
                  </TableCell>

                  {/* 발송 시간 */}
                  <TableCell className="text-sm text-gray-600 whitespace-nowrap">
                    {formatKSTDateTime(schedule.reserved_at)}
                  </TableCell>

                  {/* 채팅방 목록 */}
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {schedule.target_rooms?.map((room) => (
                        <span
                          key={room.id}
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            room.sent_at
                              ? 'bg-green-100 text-green-700'
                              : room.error_msg
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                          title={
                            room.sent_at
                              ? `전송 완료: ${formatKSTDateTime(room.sent_at)}`
                              : room.error_msg
                              ? `실패: ${room.error_msg}`
                              : '미전송'
                          }
                        >
                          {room.room_name}
                          {room.sent_at && <span className="ml-1">✓</span>}
                          {room.error_msg && !room.sent_at && <span className="ml-1">✗</span>}
                        </span>
                      ))}
                    </div>
                  </TableCell>

                  {/* 상태 배지 */}
                  <TableCell className="text-center">
                    <Badge variant={STATUS_VARIANT[schedule.status]}>
                      {STATUS_LABEL[schedule.status]}
                    </Badge>
                  </TableCell>

                  {/* 삭제 버튼 */}
                  <TableCell className="text-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(schedule.id)}
                      disabled={deletingId === schedule.id || schedule.status === 'PROCESSING'}
                      className="h-8 w-8 text-gray-400 hover:text-red-500"
                      title="예약 삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
