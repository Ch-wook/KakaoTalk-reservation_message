# 카카오톡 다중 예약 메시지 서비스 - 설치 및 실행 가이드

## 아키텍처

```
[웹 대시보드 - Next.js]  ←→  [Supabase DB]  ←→  [로컬 에이전트 - Python]
   예약 입력/관리              데이터 저장          카카오톡 PC 자동 제어
```

---

## 1단계: Supabase 설정

1. [supabase.com](https://supabase.com) 에서 새 프로젝트 생성
2. **SQL Editor** 탭에서 `supabase/schema.sql` 파일 내용을 붙여넣고 실행
3. **Settings > API** 에서 다음 두 값을 복사:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → 에이전트용 `SUPABASE_SERVICE_KEY`

---

## 2단계: 웹 대시보드 실행

```bash
# 의존성 설치
npm install

# 환경변수 설정
cp .env.local.example .env.local
# .env.local 파일을 열어 Supabase URL과 anon key 입력

# 개발 서버 시작
npm run dev
# → http://localhost:3000 에서 대시보드 접속
```

---

## 3단계: Python 에이전트 설정 및 실행

```bash
# Python 3.9+ 필요
cd agent

# 가상환경 생성 (권장)
python -m venv venv
venv\Scripts\activate

# 패키지 설치
pip install -r requirements.txt

# 환경변수 설정
copy .env.example .env
# .env 파일을 열어 SUPABASE_URL과 SUPABASE_SERVICE_KEY 입력

# 에이전트 실행
python agent.py
```

### 에이전트 실행 전 체크리스트
- [ ] Windows PC에서 카카오톡 PC 버전 실행 및 로그인 완료
- [ ] `agent/.env` 파일에 Supabase service_role key 입력 (anon key X)
- [ ] 화면 해상도 및 DPI 설정이 100%인지 확인 (pyautogui 좌표 정확도)

---

## 사용 방법

1. 웹 대시보드(`localhost:3000`)에서 메시지·시간·채팅방 입력 후 **예약하기** 클릭
2. 로컬 에이전트가 1분마다 Supabase를 폴링하여 예약 시간이 된 메시지를 자동 발송
3. 대시보드에서 상태 변화 확인 (대기중 → 발송중 → 성공/실패)

---

## 주의사항

| 항목 | 내용 |
|------|------|
| 채팅방 이름 | 카카오톡 채팅방 이름과 **정확히** 일치해야 함 |
| 에이전트 실행 | 발송하려는 PC에서 실행해야 함 |
| 카카오톡 상태 | 에이전트 실행 중 카카오톡을 최소화하거나 다른 작업 금지 |
| 타임존 | 웹 대시보드는 로컬 시간 기준, DB는 UTC 저장 |
| 방 사이 지연 | 도배 방지를 위해 방 사이 1.5~3초 랜덤 지연 적용 |
