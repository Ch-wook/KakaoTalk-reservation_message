# 카카오톡 다중 예약 메시지 서비스 - 진행 현황

## 현재 상태 (2026-05-19)

| 항목 | 상태 |
|------|------|
| Next.js 웹 대시보드 | 완성 |
| Supabase DB (schema.sql) | 적용 완료 |
| Supabase DB (schema_v2.sql) | 적용 완료 |
| Supabase DB (schema_v3.sql) | **미적용 — 아래 참고** |
| Python 에이전트 패키지 설치 | 완료 |
| 카카오톡 발송 테스트 | 성공 확인 (최현욱 방) |

---

## ⚠️ 다음에 해야 할 작업

### 1. schema_v3.sql Supabase에 적용 (이미지 업로드 기능 활성화)
Supabase 대시보드 → SQL Editor → `supabase/schema_v3.sql` 내용 붙여넣기 → Run

이 SQL이 적용되어야 이미지 드래그앤드롭 업로드가 동작합니다.

### 2. 에이전트 재시작
`agent/agent.py`를 수정했으므로 실행 중이면 재시작 필요.

---

## Supabase 정보

- **URL**: `https://uhgadcavrbdtpxdfzslk.supabase.co`
- **Anon Key**: `sb_publishable_ZC4-jg85OvRm3zvtjDqc2g_Il_wrMGp`
- `.env.local` 파일과 `agent/.env` 파일에 저장됨

---

## 실행 방법

### 웹 서버
```bash
cd C:\Users\user\Documents\kakao-message
npm run dev
# → http://localhost:3000
```

### Python 에이전트
```bash
cd C:\Users\user\Documents\kakao-message\agent
py agent.py
```
- 카카오톡 PC 버전이 로그인된 상태여야 함
- 에이전트 로그: `agent/agent.log`

---

## 구현된 기능

- 예약 메시지 등록 (메시지 + 이미지 + 발송 시간 + 채팅방 복수 선택)
- **이미지 드래그앤드롭 업로드** (Supabase Storage → URL 자동 저장, 여러 장 동시 업로드)
- **이미지 여러 장 전송** (에이전트가 순서대로 각각 전송)
- **예약 목록 이미지 미리보기** (업로드 이미지는 썸네일, 로컬 경로는 아이콘)
- 이미지 로컬 파일 경로 직접 입력도 병행 지원 (`C:\Photos\img.jpg`)
- **발송 예정시간 기본값 = 현재시간** (이전: +1시간)
- 채팅방 자동완성 (발송 성공한 방이 드롭다운으로 표시)
- **채팅방 오타 방지** — 발송 이력 없는 방은 주황 배지 + 경고, 제출 시 confirm 다이얼로그
- 공지(게시판) 등록 옵션
- 에이전트 실시간 상태 표시 (대시보드 우측 상단 🟢🟡🔴)
- 발송 실패 채팅방별 원인 기록

---

## 발송 실패 원인 및 수정 이력

### SetForegroundWindow 오류 (2026-05-19 수정)
**증상**: `(0, 'SetForegroundWindow', 'No error message is available')` 에러로 전 채팅방 실패  
**원인**: Windows 보안 정책 — 포어그라운드가 아닌 프로세스가 강제로 창 활성화 불가  
**수정**: `force_foreground()` 함수 추가. `AttachThreadInput`으로 포어그라운드 스레드의 입력 큐를 임시 공유 후 `SetForegroundWindow` 호출

### mark_room_done 버그 (2026-05-19 수정)
**증상**: 발송 실패한 채팅방에도 ✓ 표시됨 (성공처럼 보임)  
**원인**: 실패 시에도 `sent_at` 컬럼이 설정되었음  
**수정**: 실패 시 `sent_at` 설정하지 않음. `error_msg`만 기록

---

## 프로젝트 파일 구조

```
kakao-message/
├── .env.local                   ← 웹 Supabase 키 (gitignore)
├── .gitignore
├── package.json
├── next.config.ts
├── tailwind.config.ts
├── PROGRESS.md                  ← 이 파일
├── app/
│   ├── layout.tsx
│   ├── page.tsx                 ← /dashboard로 리다이렉트
│   └── dashboard/
│       └── page.tsx             ← 메인 대시보드
├── components/
│   ├── ui/                      ← Button, Badge, Card, Input 등
│   ├── agent-status.tsx         ← 에이전트 상태 표시
│   ├── schedule-form.tsx        ← 예약 폼 (이미지 다중 업로드, 오타 경고)
│   └── schedule-list.tsx        ← 예약 목록 테이블 (이미지 미리보기)
├── lib/
│   ├── supabase.ts              ← CRUD 함수 + uploadScheduleImage
│   └── utils.ts
├── types/index.ts
├── supabase/
│   ├── schema.sql               ← 최초 1회 실행
│   ├── schema_v2.sql            ← 최초 1회 실행 (agent_status, rooms_cache 등)
│   └── schema_v3.sql            ← ⚠️ 미적용 — Storage 버킷 생성 (이미지 업로드용)
└── agent/
    ├── .env                     ← 에이전트 Supabase 키 (gitignore)
    ├── agent.py                 ← 카카오톡 자동화 에이전트 v2
    ├── agent.log                ← 실행 로그
    └── requirements.txt
```

---

## DB 테이블 구조

| 테이블 | 설명 |
|--------|------|
| `schedules` | 예약 메시지 (message, reserved_at, status, image_url, is_notice) |
| `target_rooms` | 발송 대상 채팅방 (room_name, sent_at, error_msg) |
| `agent_status` | 에이전트 하트비트 (last_seen, kakao_running) |
| `rooms_cache` | 발송 성공한 채팅방 캐시 (자동완성용) |

### image_url 컬럼 포맷
- 이미지 1장: `"https://...supabase.co/.../img.jpg"` 또는 `"C:\\Photos\\img.jpg"`
- 이미지 여러 장: `'["url1", "url2", "C:\\local\\img.jpg"]'` (JSON 배열 문자열)
- 에이전트와 UI 모두 두 포맷 자동 감지

---

## 에이전트 카카오톡 동작 방식

```
1. 60초마다 Supabase 폴링
2. PENDING & reserved_at ≤ 현재시각 인 예약 발견
3. 상태를 PROCESSING으로 선점 (중복 발송 방지)
4. 카카오톡 창 감지 (win32gui 사용)
5. 각 채팅방마다:
   a. Ctrl+F → 방이름 붙여넣기 → Down → Enter
   b. 채팅창 열림 확인
   c. 이미지 있으면 순서대로 클립보드 붙여넣기 전송 (여러 장 지원)
   d. 텍스트 클립보드로 붙여넣기 → Enter 전송
   e. 공지 옵션이면 우클릭 → 공지로 등록 시도
   f. 1.5~3초 랜덤 대기 (도배 방지)
6. 전체 완료 후 SUCCESS / FAILED 업데이트
7. 성공한 채팅방은 rooms_cache에 저장
8. 30초마다 하트비트 업데이트 (대시보드 상태 표시용)
```

---

## 알려진 이슈 / 남은 작업

### 해결된 것
- [x] pywin32 버전 불일치 (306 → 311)
- [x] comtypes Python 3.14 호환성 (1.4.5 → 1.4.16)
- [x] supabase-py 신형 키 형식 미지원 (2.7.4 → 2.30.0)
- [x] Windows cp949 콘솔 인코딩 오류
- [x] schema_v2.sql 중복 실행 시 에러 (DROP POLICY IF EXISTS 추가)
- [x] SetForegroundWindow 오류로 전 채팅방 발송 실패 (AttachThreadInput 방식으로 수정)
- [x] 실패한 채팅방에 sent_at이 설정되어 UI에서 성공처럼 보이는 버그

### 남아있는 것
- [ ] **schema_v3.sql 적용** (이미지 드래그앤드롭 업로드를 위한 Storage 버킷 생성)
- [ ] 에이전트를 PC 시작 시 자동 실행하도록 설정 (작업 스케줄러)
- [ ] 채팅방 검색 후 Enter 시 정확한 채팅방이 선택되는지 추가 검증 필요
  - 현재: Ctrl+F → 방이름 입력 → Down → Enter 방식
  - 카카오톡 버전에 따라 동작이 다를 수 있음
- [ ] 공지 등록 기능은 카카오톡 UI에 따라 성공률이 다를 수 있음

---

## Python 패키지 (설치 완료)

```
supabase==2.30.0   (최신, 신형 sb_publishable_ 키 지원)
pywinauto==0.6.8
pyautogui==0.9.54
pyperclip==1.9.0
python-dotenv==1.0.1
Pillow>=10.0.0     (12.2.0 설치됨)
pywin32==311
requests==2.32.3
comtypes>=1.4.16   (1.4.16 설치됨, Python 3.14 호환)
```
