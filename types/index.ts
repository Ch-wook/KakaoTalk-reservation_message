export type ScheduleStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED'

export interface TargetRoom {
  id: string
  schedule_id: string
  room_name: string
  sent_at: string | null
  error_msg: string | null
}

export interface Schedule {
  id: string
  message: string
  reserved_at: string
  status: ScheduleStatus
  image_url: string | null
  is_notice: boolean
  created_at: string
  target_rooms?: TargetRoom[]
}

export interface CreateScheduleInput {
  message: string
  reservedAt: Date
  roomNames: string[]
  imageUrl?: string
  isNotice?: boolean
}

export interface AgentStatus {
  id: string
  last_seen: string | null
  kakao_running: boolean
}
