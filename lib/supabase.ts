import { createClient } from '@supabase/supabase-js'
import type { Schedule, TargetRoom, AgentStatus } from '@/types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ── 예약 CRUD ─────────────────────────────────────────────

export async function getSchedules(): Promise<Schedule[]> {
  const { data, error } = await supabase
    .from('schedules')
    .select('*, target_rooms (*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Schedule[]) ?? []
}

export async function createSchedule(
  message: string,
  reservedAt: Date,
  roomNames: string[],
  imageUrl?: string,
  isNotice?: boolean
): Promise<Schedule> {
  const { data: schedule, error: scheduleError } = await supabase
    .from('schedules')
    .insert({
      message,
      reserved_at: reservedAt.toISOString(),
      status: 'PENDING',
      image_url: imageUrl ?? null,
      is_notice: isNotice ?? false,
    })
    .select()
    .single()

  if (scheduleError) throw scheduleError
  if (!schedule) throw new Error('예약 생성에 실패했습니다.')

  const rooms = roomNames.map((room_name) => ({
    schedule_id: schedule.id,
    room_name: room_name.trim(),
  }))

  const { error: roomsError } = await supabase.from('target_rooms').insert(rooms)
  if (roomsError) {
    await supabase.from('schedules').delete().eq('id', schedule.id)
    throw roomsError
  }

  return schedule as Schedule
}

export async function deleteSchedule(id: string): Promise<void> {
  const { error } = await supabase.from('schedules').delete().eq('id', id)
  if (error) throw error
}

// ── 이미지 업로드 ─────────────────────────────────────────

export async function uploadScheduleImage(file: File): Promise<string> {
  const ext = file.name.split('.').pop()
  const filename = `${Date.now()}.${ext}`

  const { data, error } = await supabase.storage
    .from('schedule-images')
    .upload(filename, file, { cacheControl: '3600', upsert: false })

  if (error) throw error

  const { data: { publicUrl } } = supabase.storage
    .from('schedule-images')
    .getPublicUrl(data.path)

  return publicUrl
}

// ── 에이전트 상태 ─────────────────────────────────────────

export async function getAgentStatus(): Promise<AgentStatus | null> {
  const { data, error } = await supabase
    .from('agent_status')
    .select('*')
    .eq('id', 'main')
    .single()
  if (error) return null
  return data as AgentStatus
}

// ── 채팅방 캐시 ───────────────────────────────────────────

export async function getCachedRooms(): Promise<string[]> {
  const { data, error } = await supabase
    .from('rooms_cache')
    .select('room_name')
    .order('last_seen', { ascending: false })
  if (error) return []
  return (data ?? []).map((r: { room_name: string }) => r.room_name)
}

export type { Schedule, TargetRoom, AgentStatus }
