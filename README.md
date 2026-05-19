# 카카오톡 다중 예약 메시지 서비스

카카오톡 공식 API는 개인 채팅방 자동 발송을 지원하지 않으므로, 로컬 PC에서 카카오톡 창을 직접 조작(매크로)하는 방식으로 구현한 예약 메시지 발송 서비스입니다.

---

## 기술 스택

| 영역 | 사용 기술 |
|------|-----------|
| 웹 프론트엔드 | Next.js 14 App Router, TypeScript, Tailwind CSS |
| UI 컴포넌트 | shadcn/ui 스타일 커스텀 컴포넌트 |
| 백엔드/DB | Supabase (PostgreSQL + Storage) |
| 로컬 에이전트 | Python 3, pywinauto, pyautogui, pyperclip, pywin32 |

---

## 아키텍처

```
[웹 대시보드 (Next.js)]  →  [Supabase DB]  ←  [Python 에이전트 (로컬 PC)]
       ↑                                               ↓
   사용자 입력                              카카오톡 창 직접 조작 (Windows)
```

- **웹 대시보드**: 예약 메시지 등록/조회, 에이전트 상태 모니터링
- **Supabase**: 예약 정보 저장, 이미지 스토리지, 에이전트 하트비트
- **Python 에이전트**: 60초마다 폴링 → 예약 시간이 된 메시지를 카카오톡으로 자동 발송

---

## 구현된 기능

### 웹 대시보드
- **예약 메시지 등록** — 메시지 내용, 발송 시간, 채팅방 복수 선택
- **이미지 드래그앤드롭 업로드** — 여러 장 동시 업로드, Supabase Storage에 저장
- **이미지 로컬 경로 입력** — `C:\Photos\img.jpg` 형식으로 직접 입력도 지원
- **예약 목록 이미지 미리보기** — URL 이미지는 썸네일, 로컬 경로는 아이콘으로 표시
- **채팅방 자동완성** — 발송 성공 이력이 있는 방이 드롭다운으로 표시
- **채팅방 오타 방지** — 발송 이력 없는 방은 주황 배지 + 경고, 제출 시 confirm 다이얼로그
- **발송 예정시간 기본값 = 현재시간** — 즉시 발송 시 편의성 향상
- **공지(게시판) 등록 옵션** — 메시지를 채팅방 공지로 등록하는 옵션
- **에이전트 실시간 상태 표시** — 대시보드 우측 상단에 🟢🟡🔴 상태 배지

### Python 에이전트
- **카카오톡 창 자동 감지** — win32gui로 실행 중인 카카오톡 프로세스 감지
- **채팅방 검색 및 입장** — Ctrl+F → 방이름 붙여넣기 → Enter
- **이미지 여러 장 순차 전송** — 클립보드로 이미지를 하나씩 붙여넣어 전송
- **텍스트 전송** — 클립보드 붙여넣기로 전송 (특수문자 안전 처리)
- **중복 발송 방지** — PROCESSING 상태로 선점 후 처리
- **성공/실패 상태 기록** — 채팅방별 성공 여부 및 실패 원인 DB 저장
- **rooms_cache 업데이트** — 발송 성공한 채팅방을 자동완성 캐시에 저장
- **하트비트** — 30초마다 last_seen 업데이트 (대시보드 상태 표시용)

---

## 프로젝트 파일 구조

```
kakao-message/
├── .env.local                   ← 웹 Supabase 키 (gitignore)
├── .env.local.example           ← 환경변수 예시
├── .gitignore
├── package.json
├── next.config.ts
├── tailwind.config.ts
├── renamed.md                   ← 이 파일
├── PROGRESS.md                  ← 상세 진행 현황 및 버그 수정 이력
├── SETUP.md                     ← 초기 설치 가이드
├── app/
│   ├── layout.tsx
│   ├── page.tsx                 ← /dashboard로 리다이렉트
│   └── dashboard/
│       └── page.tsx             ← 메인 대시보드
├── components/
│   ├── ui/                      ← Button, Badge, Card, Input, Textarea, Table
│   ├── agent-status.tsx         ← 에이전트 상태 표시 컴포넌트
│   ├── schedule-form.tsx        ← 예약 폼 (이미지 다중 업로드, 오타 경고)
│   └── schedule-list.tsx        ← 예약 목록 테이블 (이미지 미리보기)
├── lib/
│   ├── supabase.ts              ← CRUD 함수 + uploadScheduleImage
│   └── utils.ts
├── types/
│   └── index.ts                 ← TypeScript 타입 정의
├── supabase/
│   ├── schema.sql               ← 최초 1회 실행 (기본 테이블)
│   ├── schema_v2.sql            ← agent_status, rooms_cache 테이블
│   └── schema_v3.sql            ← Storage 버킷 생성 (이미지 업로드용)
└── agent/
    ├── .env                     ← 에이전트 Supabase 키 (gitignore)
    ├── .env.example             ← 환경변수 예시
    ├── agent.py                 ← 카카오톡 자동화 에이전트
    ├── agent.log                ← 실행 로그
    └── requirements.txt         ← Python 패키지 목록
```

---

## DB 테이블 구조

| 테이블 | 주요 컬럼 | 설명 |
|--------|-----------|------|
| `schedules` | message, reserved_at, status, image_url, is_notice | 예약 메시지 |
| `target_rooms` | room_name, sent_at, error_msg, schedule_id | 발송 대상 채팅방 |
| `agent_status` | last_seen, kakao_running | 에이전트 하트비트 |
| `rooms_cache` | room_name | 발송 성공 채팅방 캐시 (자동완성용) |

### image_url 포맷
- 이미지 1장: `"https://...supabase.co/.../img.jpg"` 또는 `"C:\\Photos\\img.jpg"`
- 이미지 여러 장: `'["url1", "url2", "C:\\local\\img.jpg"]'` (JSON 배열 문자열)

---

## 에이전트 동작 흐름

```
1. 60초마다 Supabase 폴링
2. PENDING & reserved_at ≤ 현재시각 인 예약 발견
3. 상태를 PROCESSING으로 선점 (중복 발송 방지)
4. 카카오톡 창 감지 (win32gui)
5. 각 채팅방마다:
   a. Ctrl+F → 방이름 붙여넣기 → Down → Enter
   b. 채팅창 열림 확인
   c. 이미지 있으면 순서대로 클립보드 붙여넣기 전송
   d. 텍스트 클립보드 붙여넣기 → Enter 전송
   e. 공지 옵션이면 우클릭 → 공지로 등록 시도
   f. 1.5~3초 랜덤 대기 (도배 방지)
6. 전체 완료 후 SUCCESS / FAILED 업데이트
7. 성공한 채팅방은 rooms_cache에 저장
```

---

## 실행 방법

### 사전 조건
- Supabase 프로젝트 생성 후 `.env.local` 및 `agent/.env` 설정
- Supabase SQL Editor에서 `schema.sql` → `schema_v2.sql` → `schema_v3.sql` 순서로 실행

### 웹 서버
```bash
npm install
npm run dev
# → http://localhost:3000
```

### Python 에이전트
```bash
cd agent
pip install -r requirements.txt
py agent.py
```
> 카카오톡 PC 버전이 로그인된 상태여야 합니다.

---

## 해결된 주요 버그

| 버그 | 원인 | 해결 |
|------|------|------|
| SetForegroundWindow 오류로 전 채팅방 발송 실패 | Windows 보안 정책으로 비활성 프로세스의 창 강제 활성화 불가 | `AttachThreadInput`으로 포어그라운드 스레드 입력 큐 임시 공유 후 활성화 |
| 실패 채팅방에 sent_at이 설정되어 성공처럼 표시 | 실패 시에도 sent_at 컬럼 업데이트됨 | 실패 시 sent_at 설정하지 않고 error_msg만 기록 |
| pywin32 버전 불일치 | pywin32 306이 설치됨 | pywin32 311로 업그레이드 |
| comtypes Python 3.14 호환성 오류 | comtypes 1.4.5가 3.14 미지원 | comtypes 1.4.16으로 업그레이드 |
| supabase-py 신형 키 형식 미지원 | supabase-py 2.7.4가 `sb_publishable_` 접두사 키 미지원 | supabase-py 2.30.0으로 업그레이드 |
| Windows cp949 콘솔 인코딩 오류 | 한국어 환경 기본 인코딩 문제 | 에이전트에 UTF-8 강제 설정 |

---

## 남은 작업

- [ ] 에이전트를 PC 시작 시 자동 실행 (Windows 작업 스케줄러)
- [ ] 채팅방 검색 후 정확한 방이 선택되는지 추가 검증 (카카오톡 버전별 UI 차이)
- [ ] 공지 등록 기능 성공률 개선
