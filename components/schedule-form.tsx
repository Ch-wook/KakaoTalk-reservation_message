'use client'

import { useState, useRef, useEffect, KeyboardEvent, DragEvent } from 'react'
import { X, Plus, Send, ImageIcon, Bell, ChevronDown, AlertTriangle, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { createSchedule, getCachedRooms, uploadScheduleImage } from '@/lib/supabase'
import type { Schedule } from '@/types'

interface ScheduleFormProps {
  onCreated: (schedule: Schedule) => void
}

function getDefaultDateTime(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function ScheduleForm({ onCreated }: ScheduleFormProps) {
  const [message, setMessage]       = useState('')
  const [reservedAt, setReservedAt] = useState(getDefaultDateTime())
  const [rooms, setRooms]           = useState<string[]>([])
  const [roomInput, setRoomInput]   = useState('')
  const [isNotice, setIsNotice]     = useState(false)
  const [images, setImages]         = useState<{ name: string; url: string }[]>([])
  const [localPath, setLocalPath]   = useState('')
  const [loading, setLoading]       = useState(false)
  const [uploading, setUploading]   = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError]           = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [cachedRooms, setCachedRooms]         = useState<string[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const roomInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getCachedRooms().then(setCachedRooms).catch(() => {})
  }, [])

  const filteredSuggestions = cachedRooms.filter(
    (r) => r.toLowerCase().includes(roomInput.toLowerCase()) && !rooms.includes(r)
  )

  const unverifiedRooms = cachedRooms.length > 0
    ? rooms.filter((r) => !cachedRooms.includes(r))
    : []

  async function handleImageFiles(files: FileList | File[]) {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (arr.length === 0) { setError('이미지 파일만 업로드할 수 있습니다.'); return }
    setUploading(true)
    setError(null)
    try {
      const uploaded = await Promise.all(
        arr.map(async (f) => ({ name: f.name, url: await uploadScheduleImage(f) }))
      )
      setImages((prev) => [...prev, ...uploaded])
    } catch (e) {
      setError(e instanceof Error ? e.message : '이미지 업로드에 실패했습니다.')
    } finally {
      setUploading(false)
    }
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDragging(false)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files.length > 0) handleImageFiles(e.dataTransfer.files)
  }

  function addRoom(name?: string) {
    const n = (name ?? roomInput).trim()
    if (!n || rooms.includes(n)) { setRoomInput(''); return }
    setRooms((prev) => [...prev, n])
    setRoomInput('')
    setShowSuggestions(false)
    roomInputRef.current?.focus()
  }

  function removeRoom(name: string) {
    setRooms((prev) => prev.filter((r) => r !== name))
  }

  function handleRoomKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter')      { e.preventDefault(); addRoom() }
    else if (e.key === 'Backspace' && roomInput === '' && rooms.length > 0)
      setRooms((prev) => prev.slice(0, -1))
    else if (e.key === 'Escape') setShowSuggestions(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!message.trim() && images.length === 0 && !localPath.trim()) return setError('메시지 또는 이미지를 입력해주세요.')
    if (!reservedAt)                           return setError('발송 시간을 선택해주세요.')
    if (rooms.length === 0)                    return setError('채팅방을 하나 이상 추가해주세요.')

    if (unverifiedRooms.length > 0) {
      const ok = window.confirm(
        `아래 채팅방은 발송 이력이 없습니다. 채팅방 이름의 오타를 확인해주세요.\n\n${unverifiedRooms.map((r) => `• ${r}`).join('\n')}\n\n그래도 예약하시겠습니까?`
      )
      if (!ok) return
    }

    setLoading(true)
    try {
      // 이미지: 업로드 URL 목록 + 로컬 경로 합산
      const allUrls = [
        ...images.map((i) => i.url),
        ...(localPath.trim() ? [localPath.trim()] : []),
      ]
      const imageUrl = allUrls.length === 0 ? undefined
        : allUrls.length === 1 ? allUrls[0]
        : JSON.stringify(allUrls)

      const schedule = await createSchedule(
        message.trim(),
        new Date(reservedAt),
        rooms,
        imageUrl,
        isNotice,
      )
      onCreated(schedule)
      setMessage('')
      setReservedAt(getDefaultDateTime())
      setRooms([])
      setIsNotice(false)
      setImages([])
      setLocalPath('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '예약 생성에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Send className="h-5 w-5 text-yellow-500" />
          새 예약 메시지
        </CardTitle>
        <CardDescription>메시지·이미지·발송 시간·채팅방을 설정하세요.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* 메시지 */}
          <div className="space-y-2">
            <Label htmlFor="message">메시지 내용</Label>
            <Textarea
              id="message"
              placeholder="보낼 메시지를 입력하세요..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
            />
          </div>

          {/* 이미지 */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-gray-400" />
              이미지 (선택, 여러 장 가능)
            </Label>

            {/* 드래그 앤 드롭 영역 */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-yellow-400 bg-yellow-50'
                  : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => { if (e.target.files) handleImageFiles(e.target.files) }}
              />
              {uploading ? (
                <p className="text-sm text-gray-500">업로드 중...</p>
              ) : (
                <div className="flex items-center gap-2 text-gray-400">
                  <Upload className="h-5 w-5 shrink-0" />
                  <p className="text-xs">이미지를 드래그하거나 클릭하여 추가 (여러 장 동시 선택 가능)</p>
                </div>
              )}
            </div>

            {/* 업로드된 이미지 목록 */}
            {images.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-gray-100 bg-gray-50 p-2">
                <p className="text-xs font-medium text-gray-500">업로드된 이미지 {images.length}장</p>
                {images.map((img, idx) => (
                  <div key={idx} className="flex items-center gap-2 rounded bg-white px-2 py-1.5 shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt={img.name} className="h-9 w-9 rounded object-cover border border-gray-200 shrink-0" />
                    <span className="flex-1 truncate text-xs text-gray-700">{img.name}</span>
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="shrink-0 text-gray-400 hover:text-red-500"
                      aria-label={`${img.name} 제거`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* 로컬 경로 직접 입력 */}
            <div className="space-y-1">
              <p className="text-xs text-gray-400">또는 에이전트 PC의 로컬 경로 직접 입력</p>
              <Input
                placeholder="예: C:\Users\user\Pictures\사진.jpg"
                value={localPath}
                onChange={(e) => setLocalPath(e.target.value)}
              />
            </div>
          </div>

          {/* 발송 시간 */}
          <div className="space-y-2">
            <Label htmlFor="reserved_at">발송 예정 시간</Label>
            <Input
              id="reserved_at"
              type="datetime-local"
              value={reservedAt}
              onChange={(e) => setReservedAt(e.target.value)}
              required
            />
          </div>

          {/* 채팅방 다중 등록 */}
          <div className="space-y-2">
            <Label>대상 채팅방</Label>
            <div className="relative">
              <div className="min-h-[42px] w-full rounded-md border border-gray-200 bg-white px-3 py-2 shadow-sm focus-within:ring-1 focus-within:ring-gray-950">
                <div className="flex flex-wrap gap-1.5">
                  {rooms.map((room) => {
                    const verified = cachedRooms.length === 0 || cachedRooms.includes(room)
                    return (
                      <span
                        key={room}
                        title={verified ? undefined : '발송 이력이 없는 채팅방입니다. 오타를 확인해주세요.'}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          verified
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-orange-100 text-orange-700'
                        }`}
                      >
                        {!verified && <AlertTriangle className="h-3 w-3 shrink-0" />}
                        {room}
                        <button
                          type="button"
                          onClick={() => removeRoom(room)}
                          className="hover:opacity-70"
                          aria-label={`${room} 삭제`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )
                  })}
                  <input
                    ref={roomInputRef}
                    value={roomInput}
                    onChange={(e) => { setRoomInput(e.target.value); setShowSuggestions(true) }}
                    onKeyDown={handleRoomKeyDown}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    placeholder={rooms.length === 0 ? '채팅방 이름 입력 후 Enter' : '추가...'}
                    className="min-w-[140px] flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                  />
                </div>
              </div>

              {/* 자동완성 드롭다운 */}
              {showSuggestions && filteredSuggestions.length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                  <div className="flex items-center gap-1 border-b px-2 py-1 text-xs text-gray-400">
                    <ChevronDown className="h-3 w-3" />
                    최근 발송 성공한 채팅방
                  </div>
                  {filteredSuggestions.map((room) => (
                    <button
                      key={room}
                      type="button"
                      onMouseDown={() => addRoom(room)}
                      className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                    >
                      {room}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 미검증 채팅방 경고 */}
            {unverifiedRooms.length > 0 && (
              <div className="flex items-start gap-1.5 rounded-md bg-orange-50 px-3 py-2 text-xs text-orange-700">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  <span className="font-medium">발송 이력 없음 (오타 확인):</span>{' '}
                  {unverifiedRooms.join(', ')}
                </span>
              </div>
            )}

            <p className="text-xs text-gray-500">
              카카오톡 채팅방 이름과 정확히 일치해야 합니다.{' '}
              <kbd className="rounded bg-gray-100 px-1 font-mono text-xs">Enter</kbd>로 추가.
              성공한 채팅방은 자동완성으로 표시됩니다.
            </p>
            {roomInput.trim() && (
              <Button type="button" variant="outline" size="sm" onClick={() => addRoom()} className="gap-1">
                <Plus className="h-3 w-3" />
                &quot;{roomInput.trim()}&quot; 추가
              </Button>
            )}
          </div>

          {/* 공지 등록 옵션 */}
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-100 p-3 hover:bg-gray-50">
            <input
              type="checkbox"
              checked={isNotice}
              onChange={(e) => setIsNotice(e.target.checked)}
              className="h-4 w-4 accent-yellow-500"
            />
            <div className="flex items-center gap-2 text-sm">
              <Bell className="h-4 w-4 text-yellow-500" />
              <span className="font-medium text-gray-700">공지로 등록</span>
              <span className="text-gray-400">— 전송 후 공지 등록 시도 (그룹채팅 전용)</span>
            </div>
          </label>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          )}

          <Button
            type="submit"
            disabled={loading || uploading}
            className="w-full bg-yellow-500 hover:bg-yellow-600 text-white"
          >
            {loading ? '예약 중...'
              : uploading ? '이미지 업로드 중...'
              : `${rooms.length > 0 ? rooms.length + '개 채팅방에 ' : ''}예약하기`}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
