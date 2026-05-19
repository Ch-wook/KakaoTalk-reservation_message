-- ============================================================
-- schema_v2.sql — 기존 schema.sql 실행 후 이 파일 실행
-- 재실행해도 에러 없이 동작합니다 (멱등성 보장)
-- ============================================================

-- ── 에이전트 상태 테이블 ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS agent_status (
  id            TEXT        PRIMARY KEY DEFAULT 'main',
  last_seen     TIMESTAMPTZ,
  kakao_running BOOLEAN     DEFAULT false
);

INSERT INTO agent_status (id, kakao_running)
VALUES ('main', false)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE agent_status ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on agent_status" ON agent_status;
CREATE POLICY "Allow all on agent_status"
  ON agent_status FOR ALL USING (true) WITH CHECK (true);

-- ── 채팅방 캐시 테이블 ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS rooms_cache (
  room_name TEXT        PRIMARY KEY,
  last_seen TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE rooms_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on rooms_cache" ON rooms_cache;
CREATE POLICY "Allow all on rooms_cache"
  ON rooms_cache FOR ALL USING (true) WITH CHECK (true);

-- ── schedules 컬럼 추가 ──────────────────────────────────────
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS is_notice BOOLEAN DEFAULT false;

-- ── target_rooms 컬럼 추가 ──────────────────────────────────
ALTER TABLE target_rooms ADD COLUMN IF NOT EXISTS error_msg TEXT;
