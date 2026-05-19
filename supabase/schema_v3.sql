-- ============================================================
-- schema_v3.sql — schema_v2.sql 실행 후 이 파일 실행
-- 이미지 업로드용 Storage 버킷 생성
-- 재실행해도 에러 없이 동작합니다 (멱등성 보장)
-- ============================================================

-- ── Storage 버킷 생성 (public) ───────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('schedule-images', 'schedule-images', true)
ON CONFLICT (id) DO NOTHING;

-- ── Storage RLS 정책 ─────────────────────────────────────────
DROP POLICY IF EXISTS "Allow public upload to schedule-images" ON storage.objects;
CREATE POLICY "Allow public upload to schedule-images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'schedule-images');

DROP POLICY IF EXISTS "Allow public read from schedule-images" ON storage.objects;
CREATE POLICY "Allow public read from schedule-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'schedule-images');

DROP POLICY IF EXISTS "Allow public delete from schedule-images" ON storage.objects;
CREATE POLICY "Allow public delete from schedule-images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'schedule-images');
