-- ============================================================
-- 카카오톡 다중 예약 메시지 서비스 DB 스키마
-- Supabase SQL Editor에서 실행하세요
-- ============================================================

-- schedules 테이블: 예약 메시지 정보
CREATE TABLE IF NOT EXISTS schedules (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  message     TEXT        NOT NULL,
  reserved_at TIMESTAMPTZ NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED')),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- target_rooms 테이블: 메시지를 보낼 채팅방 목록
CREATE TABLE IF NOT EXISTS target_rooms (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  schedule_id UUID        NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  room_name   TEXT        NOT NULL,
  sent_at     TIMESTAMPTZ
);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_schedules_status       ON schedules(status);
CREATE INDEX IF NOT EXISTS idx_schedules_reserved_at  ON schedules(reserved_at);
CREATE INDEX IF NOT EXISTS idx_target_rooms_schedule  ON target_rooms(schedule_id);

-- Row Level Security 활성화
ALTER TABLE schedules    ENABLE ROW LEVEL SECURITY;
ALTER TABLE target_rooms ENABLE ROW LEVEL SECURITY;

-- 개발용 전체 접근 정책 (프로덕션에서는 사용자 인증 기반으로 수정 필요)
CREATE POLICY "Allow all on schedules"
  ON schedules FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all on target_rooms"
  ON target_rooms FOR ALL USING (true) WITH CHECK (true);
